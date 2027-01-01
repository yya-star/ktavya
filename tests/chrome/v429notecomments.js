// הערת מגיה על טקסט שיש בו הערת שוליים (tests/fixtures/wordmode/make_notes.py), דרך הכפתור ועם תשובה: ההערה באמצע הבחירה,
// בסופה, בשתי פסקאות, ובחירה שכולה הציון. במסמך Word פתוח, ובייצוא של חיבור רושם. usage: node v429notecomments.js <KtavYad.html>
const puppeteer = require('puppeteer-core'),
  fs = require('fs'),
  path = require('path')
const file = fs.readFileSync(path.join(__dirname, '../fixtures/wordmode/notes4.docx')).toString('base64')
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
  const out = await p.evaluate(async data => {
    const { app } = await import('ky/src/ctx.js'),
      F = await import('ky/src/io/fileops.js'),
      { runCommand } = await import('ky/src/commands.js'),
      { commentsOf } = await import('ky/src/doc/comments.js'),
      { TextSelection } = await import('prosemirror-state'),
      { exportDOCX } = await import('ky/src/io/export.js'),
      { writeWordDocx } = await import('ky/src/word/wordmode.js'),
      { zipParts } = await import('ky/src/io/docx/parts.js'),
      out = {}
    const open = bytes => F.openWord(new File([bytes], 'מסמך.docx'))
    await open(Uint8Array.from(atob(data), c => c.charCodeAt(0)))
    const until = async test => {
      for (let i = 0; i < 100 && !test(); i++) await new Promise(r => setTimeout(r, 30))
    }
    /** ממלא את חלון ההערה ומאשר */
    const fill = async text => {
      await until(() => document.querySelector('.cmt-dialog textarea'))
      document.querySelector('.cmt-dialog textarea').value = text
      document.querySelector('.cmt-dialog button.pri').click()
      await until(() => !document.querySelector('.cmt-dialog'))
    }
    /** המקום של טקסט, ושל הציון הראשון אחריו */
    const find = text => {
      let at = -1,
        note = null
      app.view.state.doc.descendants((n, pos) => {
        if (at < 0 && n.isText && n.text.includes(text)) at = pos + n.text.indexOf(text)
        if (at >= 0 && !note && n.type.name === 'note') note = [pos, pos + n.nodeSize]
      })
      return { at, note }
    }
    const comment = async (from, to, text) => {
      app.view.dispatch(app.view.state.tr.setSelection(TextSelection.create(app.view.state.doc, from, to)))
      await runCommand('comment_add')
      await fill(text)
      await runCommand('comment_reply')
      await fill('תשובה: ' + text)
    }
    await comment(find('צוק טירה מגדל').at, find('בית נחל ירח מפתח').at + 3, 'הערת שוליים באמצע')
    const last = find('חלון דלת פרח עץ')
    await comment(last.at, last.note[1], 'הערת שוליים בסוף')
    await comment(find('טירה כרמל חלון רימון').at, find('פרח נחל רימון').at + 3, 'שתי פסקאות')
    await comment(...find('פסקה5').note, 'רק הציון')
    /** הטקסט בגוף של כל הערה */
    const list = () =>
      commentsOf(app.tab.meta).map(c => {
        let text = ''
        app.view.state.doc.descendants((n, pos, parent) => {
          if (n.type.name === 'note') return false
          if (n.isText && n.marks.some(m => m.attrs.id === c.id)) text += n.text
          return true
        })
        return [c.text, (c.replies || []).map(r => r.text).join(), text]
      })
    const pairs = async bytes => {
      const read = zipParts(bytes.slice().buffer),
        text = async name => {
          const raw = await read(name, true)
          return raw ? new TextDecoder().decode(raw) : ''
        },
        body = await text('word/document.xml'),
        notes = (await text('word/footnotes.xml')) + (await text('word/endnotes.xml')),
        ids = (xml, name) =>
          [...xml.matchAll(new RegExp(`<w:${name}\\b[^>]*w:id="(\\d+)"`, 'g'))].map(m => m[1]).sort(),
        all = ids(await text('word/comments.xml'), 'comment').join()
      return {
        comments: all.split(',').length,
        whole: ['commentRangeStart', 'commentRangeEnd', 'commentReference'].map(
          n => [...ids(body, n), ...ids(notes, n)].sort().join() === all
        ),
        inNotes: ids(notes, 'commentReference').length
      }
    }
    out.added = list()
    const { bytes } = await writeWordDocx(app.view.state.doc, app.tab.meta, app.tab.wordPkg)
    out.saved = await pairs(bytes)
    await open(bytes)
    out.reopened = list()

    // פסקה שלא נכתבת כפסקה, וטקסט שנמחק עם ההערה שעליו: ההערה עצמה נשארת בקובץ
    const gone = find('כותרת ורד').at
    await comment(gone, gone + 5, 'הטקסט נמחק')
    app.view.dispatch(app.view.state.tr.delete(gone, gone + 5))
    const less = (await writeWordDocx(app.view.state.doc, app.tab.meta, app.tab.wordPkg)).bytes
    out.textDeleted = await pairs(less)
    await open(less)
    out.kept = list().some(c => c[0] === 'הטקסט נמחק')

    await F.convertWord(app.tab, {})
    out.exported = await pairs(new Uint8Array(await exportDOCX(app.view.state.doc, app.tab.meta).blob.arrayBuffer()))
    return out
  }, file)
  console.log(JSON.stringify({ ...out, errors }))
  await b.close()
})().catch(e => {
  console.log(JSON.stringify({ error: String(e).slice(0, 400) }))
  process.exit(1)
})
