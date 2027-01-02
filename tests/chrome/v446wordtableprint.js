// "הדפסת דפי הכתיבה" של מסמך Word: בטבלה שנחתכת בין עמודים כל שורה עומדת בדף המודפס במקום שבו היא על המסך, עם שורת
// כותרת חוזרת ובלעדיה, וגם כשהדפדפן טוען גופנים מחדש בזמן ההדפסה. אחרי ההדפסה גובה השורות על המסך לא השתנה
// usage: node v446wordtableprint.js <KtavYad.html>
const puppeteer = require('puppeteer-core'),
  path = require('path'),
  opened = require('./opened')
const html = path.resolve(process.argv[2] || path.join(__dirname, '../../source/KtavYad.html'))
;(async () => {
  const b = await puppeteer.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--allow-file-access-from-files'],
    headless: true
  })
  const p = await b.newPage(),
    errs = []
  p.on('pageerror', e => errs.push(String(e).slice(0, 150)))
  await p.setViewport({ width: 1400, height: 1000 })
  await p.evaluateOnNewDocument(() => {
    window.printed = 0
    window.print = () => window.printed++
  })
  await p.goto('file://' + html)
  await opened(p)
  await p.evaluate(async () => {
    const F = await import('ky/src/io/fileops.js')
    const { zipSync, strToU8 } = await import('fflate')
    const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
      OFFICE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
      PACKAGE = 'http://schemas.openxmlformats.org/package/2006/',
      WORDS = ['ענן', 'גשם', 'שלג', 'ברד', 'קשת', 'נחל', 'עמק']
    let id = 1000,
      seed = 5
    const rnd = n => (seed = (seed * 16807) % 2147483647) % n,
      // לכל פסקה מספר משלה, כדי למצוא אותה על המסך ובדף המודפס
      par = n =>
        `<w:p><w:pPr><w:bidi/></w:pPr><w:r><w:t>${id++} ${Array.from({ length: n }, () => WORDS[rnd(7)]).join(' ')}</w:t></w:r></w:p>`,
      cell = () => `<w:tc><w:tcPr><w:tcW w:w="3000" w:type="dxa"/></w:tcPr>${par(2 + rnd(16))}</w:tc>`,
      row = head => `<w:tr>${head ? '<w:trPr><w:tblHeader/></w:trPr>' : ''}${cell()}${cell()}${cell()}</w:tr>`,
      table = (n, head) =>
        `<w:tbl><w:tblPr><w:bidiVisual/><w:tblW w:w="9000" w:type="dxa"/></w:tblPr><w:tblGrid>${'<w:gridCol w:w="3000"/>'.repeat(3)}</w:tblGrid>${Array.from({ length: n }, (_, i) => row(head && !i)).join('')}</w:tbl>`,
      size = (w, h) =>
        `<w:sectPr><w:pgSz w:w="${w}" w:h="${h}"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr>`,
      rels = (type, target) =>
        `<Relationships xmlns="${PACKAGE}relationships"><Relationship Id="rId1" Type="${OFFICE}/${type}" Target="${target}"/></Relationships>`
    const body =
      par(40) +
      table(40, false) +
      par(30) +
      table(40, true) +
      `<w:p><w:pPr>${size(11906, 16838)}</w:pPr></w:p>` +
      table(30, true) +
      size(16838, 11906)
    const file = zipSync({
      '[Content_Types].xml': strToU8(
        `<Types xmlns="${PACKAGE}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`
      ),
      '_rels/.rels': strToU8(rels('officeDocument', 'word/document.xml')),
      'word/document.xml': strToU8(`<w:document xmlns:w="${W}"><w:body>${body}</w:body></w:document>`)
    })
    await F.openFile(new File([file], 'טבלאות.docx'))
  })
  await opened.until(p, () => document.querySelectorAll('.ProseMirror tr.pw-w').length > 3)
  await new Promise(r => setTimeout(r, 800))
  const lineHeight = () => p.evaluate(() => getComputedStyle(document.querySelector('.ProseMirror td p')).lineHeight)
  const before = await lineHeight()
  // המקום של כל פסקה על המסך: העמוד, והמרחק מראשו
  const screen = await p.evaluate(async () => {
    const { services } = await import('ky/src/ctx/services.js')
    const { sheetContext, sheetTop } = await import('ky/src/ui/pages/printsheet.js')
    const pw = services.pageWrite
    pw.paginate(true)
    const ctx = sheetContext(pw),
      tops = pw.pages.map((_, i) => sheetTop(ctx, i)),
      out = {}
    for (const e of ctx.editor.querySelectorAll('p')) {
      const key = e.textContent.match(/^\d{4}/)?.[0]
      if (!key || e.closest('.pw-w')) continue
      const y = e.getBoundingClientRect().top,
        page = tops.findLastIndex(t => t <= y + 1)
      out[key] = [page, (y - tops[page]) / ctx.ratio]
    }
    return out
  })
  await p.evaluate(async () => void (await import('ky/src/ui/pages/standardprint.js')).standardPrint())
  await opened.until(p, () => window.printed)
  await p.emulateMediaType('print')
  await new Promise(r => setTimeout(r, 800))
  const paper = await p.evaluate(() =>
    [...document.querySelectorAll('#print-root .standard-sheet')].map(sheet => {
      const box = sheet.getBoundingClientRect(),
        out = []
      for (const e of sheet.querySelectorAll('p')) {
        const key = e.textContent.match(/^\d{4}/)?.[0],
          r = e.getBoundingClientRect()
        if (key && !e.closest('.pw-w') && r.top > box.top - 1 && r.top < box.bottom) out.push([key, r.top - box.top])
      }
      return out
    })
  )
  // עד 4 פיקסלים: הקווים של הטבלה מתעגלים לפי ההגדלה של המסך, וההפרש מצטבר משורה לשורה
  const found = paper.flatMap((list, page) => list.map(([key, y]) => [key, page, y])),
    moved = found.filter(([key, page, y]) => screen[key][0] !== page || Math.abs(screen[key][1] - y) > 4),
    missing = Object.keys(screen).filter(key => !found.some(f => f[0] === key))
  const pdf = Buffer.from(await p.pdf({ preferCSSPageSize: true, printBackground: true })).toString('latin1')
  await p.emulateMediaType(null)
  await new Promise(r => setTimeout(r, 500))
  const out = {
    paragraphs: Object.keys(screen).length,
    manyPages: paper.length > 8,
    pdfPages: (pdf.match(/\/MediaBox/g) || []).length === paper.length,
    moved: moved.length,
    missing: missing.length,
    lineHeightKept: (await lineHeight()) === before
  }
  if (errs.length) out.errs = errs
  console.log(JSON.stringify(out))
  await b.close()
})()
