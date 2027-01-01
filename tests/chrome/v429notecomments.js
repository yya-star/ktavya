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
    const box = () => document.querySelector('.cmt-dialog textarea')
    /** מסמן, פותח את החלון, ממלא ומאשר. מיד אחרי שהחלון הקודם נסגר הדפדפן עוד יכול להזיז את הבחירה, ואז מסמנים שוב */
    const ask = async (command, from, to, text) => {
      for (let i = 0; i < 20 && !box(); i++) {
        app.view.dispatch(app.view.state.tr.setSelection(TextSelection.create(app.view.state.doc, from, to)))
        await runCommand(command)
        if (!box()) await new Promise(r => setTimeout(r, 300))
      }
      box().value = text
      document.querySelector('.cmt-dialog button.pri').click()
      await until(() => !box())
    }
    const comment = async (from, to, text) => {
      await ask('comment_add', from, to, text)
      await ask('comment_reply', from, to, 'תשובה: ' + text)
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

    // סימנים שעומדים בקובץ בין הפסקאות: סימניות ריקות, גם זו בתוך זו, סימנייה על פסקה שלמה, ואחת שמתחילה בתוך פסקה
    const { marksIntoParagraphs } = await import('ky/src/io/docx/rangemarks.js')
    const start = (id, name = 'bookmark') => `<w:${name}Start w:id="${id}"/>`,
      end = (id, name = 'bookmark') => `<w:${name}End w:id="${id}"/>`,
      para = (text, inside = '') => `<w:p><w:pPr/>${inside}<w:r><w:t>${text}</w:t></w:r></w:p>`,
      NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'
    const moved = body => {
      const doc = new DOMParser().parseFromString(`<w:body ${NS}>${body}</w:body>`, 'application/xml')
      marksIntoParagraphs(doc)
      return [...doc.documentElement.children].map(el =>
        [...el.children]
          .filter(c => c.localName !== 'pPr')
          .map(c => c.textContent || c.localName.replace(/^.*(Start|End)$/, '$1') + c.getAttribute('w:id'))
          .join(' ')
      )
    }
    out.marks = {
      empty: moved(para('א') + start(1) + end(1) + para('ב')),
      nested: moved(para('א') + start(1) + start(2) + end(2) + end(1) + para('ב')),
      comment: moved(para('א') + start(1, 'commentRange') + end(1, 'commentRange') + para('ב')),
      whole: moved(para('א') + start(1) + para('ב') + end(1) + start(2) + para('ג') + end(2)),
      inside: moved(para('א', start(1)) + end(1) + start(2) + end(2) + para('ב')),
      last: moved(para('א') + start(1) + end(1)),
      first: moved(start(1) + end(1) + para('א'))
    }
    // ובקובץ שלם, אחרי שמירה
    const { zipSync, strToU8 } = await import('fflate'),
      source = Uint8Array.from(atob(data), c => c.charCodeAt(0)),
      read = zipParts(source.slice().buffer),
      files = {}
    for (const name of read.names()) files[name] = await read(name, true)
    const names = /<w:bookmark(?:Start|End)\b[^>]*w:id="90\d"[^>]*>/g,
      empties =
        '<w:bookmarkStart w:id="900" w:name="outer"/><w:bookmarkStart w:id="901" w:name="inner"/><w:bookmarkEnd w:id="901"/><w:bookmarkEnd w:id="900"/>',
      xml = new TextDecoder().decode(files['word/document.xml']).replace('</w:p>', '</w:p>' + empties)
    files['word/document.xml'] = strToU8(xml)
    await open(zipSync(files))
    const again = (await writeWordDocx(app.view.state.doc, app.tab.meta, app.tab.wordPkg)).bytes,
      written = new TextDecoder().decode(await zipParts(again.slice().buffer)('word/document.xml', true))
    out.emptySaved = written.match(names)?.join('') === empties

    await open(less)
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
