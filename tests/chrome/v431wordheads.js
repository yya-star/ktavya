// כותרות עליונות ותחתונות במסמך Word פתוח (tests/fixtures/wordmode/make_heads.py): החלון מציג את מה שבקובץ, עריכה משנה רק
// את הטקסט שנערך, שדה נמחק בשלמותו, ונוספות כותרת תחתונה במסמך שאין בו, ועמוד ראשון שונה. שאר הקובץ לא משתנה.
// usage: node v431wordheads.js <KtavYad.html>
const puppeteer = require('puppeteer-core'),
  fs = require('fs'),
  path = require('path')
const w = ms => new Promise(r => setTimeout(r, ms))
const fixture = name => fs.readFileSync(path.join(__dirname, '../fixtures/wordmode', name)).toString('base64')
;(async () => {
  const b = await puppeteer.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--allow-file-access-from-files'],
    headless: true,
    defaultViewport: { width: 1300, height: 850 }
  })
  const p = await b.newPage(),
    errors = [],
    out = {}
  p.on('pageerror', e => errors.push(String(e).slice(0, 200)))
  await p.goto('file://' + path.resolve(process.argv[2]), { waitUntil: 'domcontentloaded' })
  await p.waitForSelector('.ProseMirror')
  const open = data =>
    p.evaluate(async data => {
      const F = await import('ky/src/io/fileops.js')
      await F.openWord(new File([Uint8Array.from(atob(data), c => c.charCodeAt(0))], 'מסמך.docx'))
    }, data)
  // טקסט בתחילת הפסקה נכנס בריצה משלו, בעיצוב שאחריו
  const ADDED = '<w:r><w:rPr><w:b/><w:bCs/><w:rtl/></w:rPr><w:t xml:space="preserve">נוסח חדש של </w:t></w:r>'
  /** הקובץ שנשמר: כל החלקים */
  const save = () =>
    p.evaluate(async () => {
      const { app } = await import('ky/src/ctx.js'),
        { writeWordDocx } = await import('ky/src/word/wordmode.js'),
        { zipParts } = await import('ky/src/io/docx/parts.js'),
        { bytes } = await writeWordDocx(app.view.state.doc, app.tab.meta, app.tab.wordPkg),
        read = zipParts(bytes.slice().buffer),
        parts = {}
      for (const n of read.names()) parts[n] = new TextDecoder().decode(await read(n, true))
      return { parts, data: btoa(String.fromCharCode(...bytes)) }
    })
  const dialog = async id => {
    await p.evaluate(async id => (await import('ky/src/commands.js')).runCommand(id), id)
    await p.waitForFunction(() => document.activeElement?.matches('.wh-page .ProseMirror'))
  }
  const shown = () =>
    p.evaluate(() => ({
      slots: [...document.querySelectorAll('.wh-top option')].map(o => o.textContent + (o.selected ? ' ✓' : '')),
      text: [...document.querySelectorAll('.wh-page .ProseMirror > *')].map(x => x.textContent),
      fields: [...document.querySelectorAll('.wh-field')].map(x => x.title + ': ' + x.textContent)
    }))
  /** הכותרת שנבחרה נפתחה לכתיבה */
  const ready = () =>
    p.waitForFunction(() => {
      const view = document.querySelector('.wh-page .ProseMirror'),
        [chosen] = document.querySelector('.wh-top select').selectedOptions
      return (
        view === document.activeElement && view.getAttribute('aria-label') === chosen.textContent.replace(' (חדשה)', '')
      )
    })
  const choose = async text => {
    await p.evaluate(text => {
      const s = document.querySelector('.wh-top select')
      s.value = [...s.options].find(o => o.textContent.includes(text)).value
      s.dispatchEvent(new Event('change'))
    }, text)
    await ready()
  }
  const press = async label => {
    await p.evaluate(
      label => [...document.querySelectorAll('.dlg button')].find(x => x.textContent.trim() === label).click(),
      label
    )
    await w(300)
  }
  const type = async (key, text) => {
    await w(250) // עד 200 אלפיות אחרי קבלת המיקוד העורך מבטל קפיצה לתחילת המסמך
    await p.keyboard.down('Control')
    await p.keyboard.press(key)
    await p.keyboard.up('Control')
    await w(50)
    await p.keyboard.type(text)
  }

  await open(fixture('heads.docx'))
  const before = (await save()).parts
  // טבלה שלא נערכה נכתבת כמו שהייתה: מאפיינים של שורה, וסגנון כותרת בתוך תא
  out.table = ['<w:tblPrEx><w:tblCellMar>', '<w:pStyle w:val="Heading1"/><w:ind w:left="0"/><w:rPr>'].map(x =>
    before['word/document.xml'].includes(x)
  )
  await dialog('header_edit')
  out.opened = await shown()
  await press('אישור')
  out.untouched = JSON.stringify((await save()).parts) === JSON.stringify(before)

  await dialog('header_edit')
  await type('Home', 'נוסח חדש של ')
  await choose('מקטע 2')
  await type('End', ' מתוקן')
  await choose('כותרת תחתונה')
  await type('Home', '')
  await p.keyboard.press('Delete') // הספרה הראשונה של השדה
  out.fieldGone = (await shown()).text
  await press('עמוד X מתוך Y')
  await press('אישור')
  const edited = await save()
  out.header1 = edited.parts['word/header1.xml'] === before['word/header1.xml'].replace(/<w:r>/, ADDED + '$&')
  out.header2 = edited.parts['word/header2.xml'] === before['word/header2.xml'].replace('שני<', 'שני מתוקן<')
  out.footer = ['PAGE', 'NUMPAGES', '"center"', 'עמוד ', ' מתוך '].map(x =>
    edited.parts['word/footer1.xml'].includes(x)
  )
  // העטיפה של Word סביב מספר העמוד נשארת, והפסקה שאחריה מחוצה לה
  out.gallery = /<w:ftr[^>]*><w:sdt>.*<w:docPartObj>.*NUMPAGES.*<\/w:sdtContent><\/w:sdt><w:p>.*<\/w:ftr>$/.test(
    edited.parts['word/footer1.xml']
  )
  out.onlyHeads = Object.keys(before).filter(n => edited.parts[n] !== before[n])

  // עמוד ראשון שונה
  await dialog('header_edit')
  await p.click('.wh-top input[type=checkbox]')
  await w(100)
  await ready()
  out.first = await shown()
  await p.keyboard.type('עמוד השער')
  await p.keyboard.press('Enter')
  await p.keyboard.type('שורה')
  await press('אישור')
  const second = await save(),
    doc = second.parts['word/document.xml']
  out.firstSaved = [
    (doc.match(/<w:titlePg\/>/g) || []).length,
    /<w:titlePg\/><w:docGrid/.test(doc),
    (doc.match(/w:type="first"/g) || []).length,
    Object.keys(second.parts).filter(n => /Roshem/.test(n))
  ]
  await open(second.data)
  await dialog('header_edit')
  out.reopened = (await shown()).slots
  await choose('עמוד ראשון')
  out.reopenedFirst = (await shown()).text
  await type('End', ' של הספר')
  await choose('כותרת תחתונה · עמוד ראשון')
  await p.keyboard.type('בהוצאת המחבר')
  await press('אישור')
  const again = await save()
  out.again = [
    (again.parts['word/document.xml'].match(/Reference [^>]*w:type="first"/g) || []).length,
    again.parts['word/headerRoshem-first.xml'].includes(' של הספר'),
    new Set([...again.parts['word/_rels/document.xml.rels'].matchAll(/ Id="([^"]*)"/g)].map(m => m[1])).size ===
      again.parts['word/_rels/document.xml.rels'].split('<Relationship ').length - 1
  ]

  // הדבקה: קישור ותמונה נכנסים עם הקשר והקובץ שלהם, וגם אחרי עריכה שנייה בלי שמירה; מה שאסור בכותרת נשאר בחוץ
  const paste = html =>
    p.evaluate(html => {
      const data = new DataTransfer()
      data.setData('text/html', html)
      document.activeElement.dispatchEvent(
        new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true })
      )
    }, html)
  const picture = color =>
    p.evaluate(color => {
      const c = document.createElement('canvas'),
        g = c.getContext('2d')
      c.width = c.height = 12
      g.fillStyle = color
      g.fillRect(0, 0, 12, 12)
      return `<img src="${c.toDataURL()}">`
    }, color)
  await open(fixture('heads.docx'))
  await dialog('header_edit')
  await paste('<p>לפני <a href="https://example.com/?a=1&b=2">קישור</a></p>')
  await press('אישור')
  await dialog('header_edit')
  await paste(await picture('red'))
  await choose('מקטע 2')
  await paste(await picture('blue'))
  await press('אישור')
  const notes = await p.evaluate(async () => {
    const { schema } = await import('ky/src/doc/schema.js'),
      { DOMSerializer } = await import('prosemirror-model'),
      { paragraph, note, table, table_row, table_cell } = schema.nodes,
      box = document.createElement('div'),
      text = (t, ...marks) => schema.text(t, marks),
      cell = t => table_cell.createAndFill(null, paragraph.create(null, text(t)))
    box.append(
      DOMSerializer.fromSchema(schema).serializeFragment(
        schema.nodes.doc.create(null, [
          paragraph.create({ style: 'zz' }, [
            text('גוף'),
            note.create({ id: 'n1', sys: 's4' }, text('הערה')),
            text(' סוף')
          ]),
          table.create(null, table_row.create(null, [cell('תא'), cell('ועוד')]))
        ]).content
      )
    )
    return box.innerHTML
  })
  await dialog('footer_edit')
  await paste(notes)
  out.pasted = (await shown()).text
  out.toast = await p.evaluate(() => [...document.querySelectorAll('.toast')].at(-1)?.textContent)
  await press('אישור')
  const linked = await save()
  /** כל קשר שכותרת מפנה אליו מוגדר, וכל קובץ שהקשר מפנה אליו קיים ומוכר */
  const linksOf = parts =>
    ['header1', 'header2', 'footer1'].map(n => {
      const rels = parts[`word/_rels/${n}.xml.rels`] || '',
        used = [...parts[`word/${n}.xml`].matchAll(/\br:(?:id|embed)="([^"]*)"/g)].map(m => m[1])
      return [
        ...used.map(id => {
          const to = new RegExp(`Id="${id}"[^>]*Target="([^"]*)"`).exec(rels)?.[1] || 'חסר'
          return to.startsWith('media/') ? 'תמונה ' + ('word/' + to in parts) : to
        }),
        /footnoteReference|<w:tbl>|w:val="zz"/.test(parts[`word/${n}.xml`])
      ]
    })
  out.links = linksOf(linked.parts)
  out.linkFiles = [
    Object.keys(linked.parts).filter(n => n.startsWith('word/media/')).length,
    linked.parts['[Content_Types].xml'].includes('Extension="png"'),
    linked.parts['word/_rels/document.xml.rels'] === before['word/_rels/document.xml.rels'],
    await p.evaluate(
      list => list.every(x => !new DOMParser().parseFromString(x, 'application/xml').querySelector('parsererror')),
      Object.entries(linked.parts).flatMap(([n, x]) => (/\.(xml|rels)$/.test(n) ? [x] : []))
    )
  ]
  await open(linked.data)
  await dialog('header_edit')
  await type('End', '!')
  await press('אישור')
  out.linksAgain = JSON.stringify(linksOf((await save()).parts)) === JSON.stringify(out.links)

  // מסמך בלי כותרות
  await open(fixture('comments.docx'))
  await dialog('footer_edit')
  out.none = await shown()
  await press('מספר העמוד')
  await press('אישור')
  const added = await save()
  out.added = [
    Object.keys(added.parts).filter(n => /Roshem/.test(n)),
    /<w:footerReference [^>]*w:type="default"/.test(added.parts['word/document.xml']),
    added.parts['[Content_Types].xml'].includes('/word/footerRoshem-default.xml'),
    added.parts['word/footerRoshem-default.xml']?.includes('PAGE')
  ]
  await p.evaluate(async () => (await import('ky/src/commands.js')).runCommand('undo'))
  out.undone = !Object.keys((await save()).parts).some(n => /Roshem/.test(n))
  out.errors = errors
  console.log(JSON.stringify(out, null, 1))
  await b.close()
})().catch(e => {
  console.log(JSON.stringify({ error: String(e.stack).slice(0, 500) }))
  process.exit(1)
})
