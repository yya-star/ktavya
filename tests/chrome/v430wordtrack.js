// שינויים במעקב במסמך Word פתוח (tests/fixtures/wordmode/make_track.py): מה שבקובץ מוצג, בלי נגיעה הקובץ נשאר כמו שהוא, מה
// שמוסיפים ומוחקים נרשם, קבלה ודחייה, ואחרי שמירה ופתיחה אותם שינויים חוזרים, וכל השאר לא משתנה.
// usage: node v430wordtrack.js <KtavYad.html>
const puppeteer = require('puppeteer-core'),
  fs = require('fs'),
  path = require('path')
const fixture = name => fs.readFileSync(path.join(__dirname, '../fixtures/wordmode', name)).toString('base64')
;(async () => {
  const b = await puppeteer.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--allow-file-access-from-files'],
    headless: true
  })
  const p = await b.newPage(),
    errors = []
  p.on('pageerror', e => errors.push(String(e).slice(0, 200)))
  await p.goto('file://' + path.resolve(process.argv[2]), { waitUntil: 'domcontentloaded' })
  await p.waitForSelector('.ProseMirror')
  const out = await p.evaluate(
    async (source, bare, boxes) => {
      const { app } = await import('ky/src/ctx.js'),
        F = await import('ky/src/io/fileops.js'),
        { runCommand } = await import('ky/src/commands.js'),
        { changesIn } = await import('ky/src/editor/track/list.js'),
        { recording, canTrack } = await import('ky/src/editor/track/dispatch.js'),
        { resolvedDoc } = await import('ky/src/editor/track/resolve.js'),
        { setDisplay, shownDoc } = await import('ky/src/editor/track/display.js'),
        { schema } = await import('ky/src/doc/schema.js'),
        { TextSelection } = await import('prosemirror-state'),
        { writeWordDocx } = await import('ky/src/word/wordmode.js'),
        { zipParts } = await import('ky/src/io/docx/parts.js')
      const bytes = Uint8Array.from(atob(source), c => c.charCodeAt(0))
      const open = data => F.openWord(new File([data], 'מסמך.docx'))
      const save = async (doc = app.view.state.doc) =>
        (await writeWordDocx(doc, app.tab.meta, JSON.parse(JSON.stringify(app.tab.wordPkg)))).bytes
      const part = async (data, name) => {
        const raw = await zipParts(data.slice().buffer)(name, true)
        return raw ? new TextDecoder().decode(raw) : ''
      }
      const list = () => changesIn(app.view.state.doc).map(c => [c.kind, c.author, c.text].join(' | '))
      /** הטקסט, וליד כל קטע השינוי שלו; ¶ – סוף של פסקה */
      const look = doc => {
        const sign = tc => (tc?.ins ? '+' : '') + (tc?.del ? '-' : ''),
          of = n => sign(Object.fromEntries(n.marks.map(m => [m.type.name, 1]))),
          lines = []
        const inline = n => {
          let s = '',
            last = null
          n.forEach(c => {
            const now = of(c)
            if (now !== last) s += (last ? ']' : '') + (now ? now + '[' : '')
            last = now
            s += c.isText ? c.text : c.type.name === 'note' ? '(' + inline(c) + ')' : '<' + c.type.name + '>'
          })
          return s + (last ? ']' : '')
        }
        doc.descendants(n => {
          if (n.isTextblock) return void lines.push(inline(n) + '¶' + sign(n.attrs.tc)) || false
          if (n.type.name === 'table_row') lines.push('שורה' + sign(n.attrs.tc))
        })
        return lines
      }
      const find = (text, doc = app.view.state.doc) => {
        let at = -1
        doc.descendants((n, pos) => {
          if (at < 0 && n.isText && n.text.includes(text)) at = pos + n.text.indexOf(text)
        })
        if (at < 0) throw Error('לא נמצא: ' + text)
        return at
      }
      const edit = fn => app.view.dispatch(fn(app.view.state.tr))
      const caret = (from, to = from) => edit(tr => tr.setSelection(TextSelection.create(tr.doc, from, to)))
      const PARTS = ['word/document.xml', 'word/footnotes.xml', 'word/settings.xml']
      const out = {}

      await open(bytes)
      out.opened = look(app.view.state.doc)
      out.list = list()
      out.recording = recording()
      const same = await save()
      out.untouched = []
      for (const n of PARTS) out.untouched.push((await part(same, n)) === (await part(bytes, n)))

      // הקלדה, מחיקה, פסקה חדשה, שורת טבלה והערה
      edit(tr => tr.insertText('ממש ', find('וסוף המשפט')))
      edit(tr => tr.delete(find('עם הדגשה') + 3, find('ובלי שינויים') + 3))
      edit(tr => tr.insertText('XY', find('חדשה ') + 2)) // בתוך הוספה של כותב אחר
      caret(find('אחרונה'))
      edit(tr => tr.split(tr.selection.from))
      edit(tr => tr.insertText('עוד ', find('בסוף.')))
      caret(find('חמש'))
      runCommand('table_delrow')
      out.edited = look(app.view.state.doc)
      const saved = await save(),
        xml = await part(saved, 'word/document.xml')
      out.plainKept = xml.includes(
        '<w:p><w:pPr><w:bidi/></w:pPr><w:r><w:rPr><w:lang w:bidi="he-IL"/><w:rtl/></w:rPr><w:t xml:space="preserve">והיא מתחברת לפסקה שאחריה.</w:t></w:r></w:p>'
      )
      out.moved = [xml.split('<w:moveFrom ').length - 1, xml.split('<w:moveTo ').length - 1]
      out.erased = [...xml.matchAll(/<w:del [^>]*(?<!\/)>(?:(?!<\/w:del>).)*<w:(t|instrText)[ >]/g)].length
      const now = look(app.view.state.doc)
      await open(saved)
      out.reopened = JSON.stringify(look(app.view.state.doc)) === JSON.stringify(now) || look(app.view.state.doc)

      // תצוגה בלי סימונים: בקובץ לעמודים אין מה שנמחק
      setDisplay('final')
      const shown = await save(shownDoc(app.view.state.doc)),
        shownXml = await part(shown, 'word/document.xml')
      out.finalPages = ['<w:del ', '<w:ins ', '<w:moveFrom ', '<w:moveTo ', 'delText'].map(x => shownXml.includes(x))
      setDisplay('all')

      for (const [name, accept] of [
        ['accepted', true],
        ['rejected', false]
      ]) {
        await open(saved)
        const expected = look(resolvedDoc(app.view.state.doc, accept))
        runCommand(accept ? 'change_accept_all' : 'change_reject_all')
        const done = await save()
        out[name] = look(app.view.state.doc)
        out[name + 'Same'] = JSON.stringify(out[name]) === JSON.stringify(expected)
        out[name + 'Left'] = (await Promise.all(PARTS.slice(0, 2).map(n => part(done, n)))).map(
          x => (x.match(/<w:(ins|del|moveFrom|moveTo|delText|delInstrText)\b/g) || []).length
        )
        out[name + 'Field'] = (await part(done, 'word/document.xml')).includes(
          '<w:instrText xml:space="preserve"> PAGE <'
        )
        await open(done)
        out[name + 'Reopened'] = JSON.stringify(look(app.view.state.doc)) === JSON.stringify(out[name])
      }

      // כיבוי נשמר בקובץ
      await open(bytes)
      runCommand('track_changes')
      edit(tr => tr.insertText('בלי רישום ', find('ופסקה')))
      const off = await save()
      out.off = [recording(), (await part(off, 'word/settings.xml')).includes('trackRevisions'), list().length]

      // אחרי פתיחה מחדש: כתיבה ודחייה באמצע מחיקה שכבר רשומה בקובץ. מה שנמחק נשאר בתג של מחיקה, ומה שחזר לא
      const tags = async data => {
        const x = new DOMParser().parseFromString(await part(data, 'word/document.xml'), 'application/xml'),
          erased = el => !!el.closest('del')
        return ['t', 'delText'].map(name =>
          [...x.getElementsByTagNameNS('*', name)]
            .filter(el => !el.closest('moveFrom') && erased(el) !== (name === 'delText'))
            .map(el => el.textContent)
        )
      }
      await open(bytes)
      edit(tr => tr.delete(find('ובלי שינויים') + 2, find('ובלי שינויים') + 9))
      await open(await save())
      for (const at of [5, 2]) {
        caret(find('לי שינו'.slice(0, at)) + at)
        edit(tr => tr.insertText('כאן'))
      }
      // מתחיל באות שבה מתחיל מה שנמחק, ולכן אין סימן בטקסט עצמו היכן הוא נכנס
      caret(find('לי'))
      edit(tr => tr.insertText('לכאן'))
      out.inside = [await tags(await save())]
      await open(await save())
      out.insideText = look(app.view.state.doc).at(-2)
      caret(find('לי') + 1)
      runCommand('change_reject')
      out.inside.push(await tags(await save()))
      out.insideText = [out.insideText, look(app.view.state.doc).at(-2)]

      // קובץ בלי settings.xml: המעקב נשאר פועל אחרי שמירה ופתיחה
      await open(Uint8Array.from(atob(bare), c => c.charCodeAt(0)))
      const none = await save()
      runCommand('track_changes')
      const made = await save()
      await open(made)
      out.bare = [await part(none, 'word/settings.xml'), recording(), await part(made, 'word/settings.xml')]
      out.bareLinks = []
      for (const n of ['[Content_Types].xml', 'word/_rels/document.xml.rels'])
        out.bareLinks.push((await part(made, n)).split('settings.xml').length - 1)

      // תמונה ליד טקסט שנמחק נשארת בשורה שלה, וסוף הפסקה נשאר מסומן
      await open(Uint8Array.from(atob(boxes), c => c.charCodeAt(0)))
      runCommand('track_changes')
      edit(tr => tr.delete(find('BeforePicture'), find(' AfterBox') + 9))
      const gone = look(app.view.state.doc)
      await open(await save())
      out.picture = JSON.stringify(look(app.view.state.doc)) === JSON.stringify(gone) || [
        gone,
        look(app.view.state.doc)
      ]

      await open(bytes)
      // טיוטה מגרסה שלא קראה את השינויים
      delete app.tab.meta.word.tracked
      out.oldDraft = canTrack()
      return out
    },
    fixture('track.docx'),
    fixture('comments.docx'),
    fixture('../v32/boxes.docx')
  )
  out.errors = errors
  console.log(JSON.stringify(out, null, 1))
  await b.close()
})().catch(e => {
  console.log(JSON.stringify({ error: String(e).slice(0, 300) }))
  process.exit(1)
})
