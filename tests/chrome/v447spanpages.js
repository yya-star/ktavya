// תא שממזג שורות ונמשך על כמה עמודים: התאים שלידו עומדים בעמודה שלהם עד סוף המיזוג, הטבלה מתחילה במקום שבו היא נמצאת
// ולא בעמוד הבא, ובתצוגה בלי עמודים, אחרי הקלדה ואחרי ביטול המיזוג התא סופר רק את השורות שלו
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')
const { zipSync, strToU8 } = await import('fflate')
const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
  OFFICE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
  PACKAGE = 'http://schemas.openxmlformats.org/package/2006/'
const par = text => `<w:p><w:pPr><w:bidi/></w:pPr>${text && `<w:r><w:t>${text}</w:t></w:r>`}</w:p>`,
  cell = (text, merge = '') =>
    `<w:tc><w:tcPr><w:tcW w:w="3000" w:type="dxa"/>${merge}</w:tcPr>${par(merge === '<w:vMerge/>' ? '' : text)}</w:tc>`,
  /** טבלה שבה בעמודה col השורות from עד to ממוזגות */
  table = (rows, col, from, to, head) =>
    `<w:tbl><w:tblPr><w:bidiVisual/><w:tblW w:w="9000" w:type="dxa"/></w:tblPr><w:tblGrid>${'<w:gridCol w:w="3000"/>'.repeat(3)}</w:tblGrid>${Array.from(
      { length: rows },
      (_, r) =>
        `<w:tr>${head && !r ? '<w:trPr><w:tblHeader/></w:trPr>' : ''}${[0, 1, 2]
          .map(c =>
            cell(
              'ענן גשם שלג ' + r,
              c !== col || r < from || r > to ? '' : r === from ? '<w:vMerge w:val="restart"/>' : '<w:vMerge/>'
            )
          )
          .join('')}</w:tr>`
    ).join('')}</w:tbl>`
const source = zipSync({
  '[Content_Types].xml': strToU8(
    `<Types xmlns="${PACKAGE}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`
  ),
  '_rels/.rels': strToU8(
    `<Relationships xmlns="${PACKAGE}relationships"><Relationship Id="rId1" Type="${OFFICE}/officeDocument" Target="word/document.xml"/></Relationships>`
  ),
  'word/document.xml': strToU8(
    `<w:document xmlns:w="${W}"><w:body>${par('קשת')}${table(110, 0, 4, 99, false)}${par('נחל')}${table(90, 1, 3, 79, true)}${par('עמק')}${table(12, 2, 2, 9, false)}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/></w:sectPr></w:body></w:document>`
  )
})
await F.openFile(new File([source], 'מיזוג.docx'))
await settle(1200)
const view = app.view,
  pw = app.pageWrite,
  tables = () => [...view.dom.querySelectorAll('table')].filter(t => !t.closest('.pw-w')),
  rowsOf = t => [...t.rows].filter(r => !r.classList.contains('pw-w')),
  places = () =>
    tables().map(t => {
      const columns = new Map()
      for (const c of rowsOf(t)[0].cells) columns.set(Math.round(c.getBoundingClientRect().left), columns.size)
      // כל תא לפי השורה והעמודה שלו במסמך
      const node = view.state.doc.nodeAt(view.posAtDOM(t, 0) - 1)
      let wrong = 0,
        left = 0,
        col = -1
      rowsOf(t).forEach((row, r) => {
        const own = [0, 1, 2].filter(c => !(left > 0 && c === col))
        left--
        ;[...row.cells].forEach((c, i) => {
          if (columns.get(Math.round(c.getBoundingClientRect().left)) !== own[i]) wrong++
          const span = node.child(r).child(i).attrs.rowspan
          if (span > 1) ((left = span - 1), (col = own[i]))
        })
      })
      return wrong
    }),
  spans = () => tables().map(t => [...t.querySelectorAll('td')].map(c => c.rowSpan).filter(n => n > 1)),
  state = () => ({
    pages: pw.pages.length,
    wrong: places(),
    // הרווח שנשאר ריק בסוף כל עמוד, חוץ מהאחרון, פחות מארבע שורות
    full: pw.pages.slice(0, -1).every(p => (p.fill || 0) < 110)
  })
pw.paginate(true)
await settle(400)
const out = { opened: state() }
// הקווים של התא הממוזג נסגרים בסוף כל עמוד: לכל גבול שהמיזוג עובר יש כיסוי ברוחב התא ובגובה השוליים
const closed = () =>
  tables().map(t => {
    const cell = [...t.querySelectorAll('td')].find(c => c.rowSpan > 1).getBoundingClientRect(),
      cuts = [...t.rows].filter(r => {
        const b = r.getBoundingClientRect()
        return r.matches('.pw-row') && b.top > cell.top && b.bottom < cell.bottom
      })
    return cuts.every(r => {
      const end = r.querySelector('.pw-spanend')?.getBoundingClientRect(),
        box = r.querySelector('.pw-rowbox').getBoundingClientRect()
      return (
        end && Math.abs(end.left - cell.left) < 3 && Math.abs(end.width - cell.width) < 5 && end.height >= box.height
      )
    })
  })
out.closed = closed()
const breaks = () => pw.pages.map(p => p.brk?.pos).join()
const first = breaks()
pw.paginate(true)
await settle(400)
out.stable = breaks() === first

view.dispatch(view.state.tr.insertText('ברד ברד ', 1))
await settle(900)
out.typed = [places(), breaks() === first.replace(/\d+/g, n => +n + 8)]

// שורה נוספת בתוך המיזוג: התא סופר אותה
const { runCommand } = await import('ky/src/commands.js')
const { TextSelection } = await import('prosemirror-state')
const at = tables()[0]
const inside = view.posAtDOM(rowsOf(at)[30].cells[0], 0) + 1
view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, inside)))
runCommand('table_row')
await settle(900)
out.rowAdded = [rowsOf(tables()[0]).length, places()]
runCommand('undo')
await settle(900)
out.undone = [rowsOf(tables()[0]).length, places()]

// תא שהטקסט שלו עצמו ממשיך דרך הגבול נשאר פתוח, והטקסט לא מכוסה
const long =
  view.posAtDOM(
    [...tables()[0].querySelectorAll('td')].find(c => c.rowSpan > 1),
    0
  ) + 1
view.dispatch(view.state.tr.insertText('ענן גשם שלג '.repeat(200), long))
await settle(900)
out.longText = [closed()[0], places()]
runCommand('undo')
await settle(900)
out.longUndone = closed()

// בלי עמודים התא סופר רק את השורות שלו, וחזרה לעמודים
const { meta } = app
meta.leaflet = {}
pw.sync()
out.noPages = spans()
delete meta.leaflet
pw.sync()
await settle(900)
out.again = state()
for (const tab of app.tabs) tab.dirty = false
return out
