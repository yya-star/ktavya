// מיפוי סגנונות בהמרת קובץ Word: הצעות לפי שם וגופן, טבלה בתצוגה המקדימה, הסגנונות חלים על העותק והבחירה נשמרת
const { app } = await import('ky/src/ctx.js')
const { zipSync, strToU8 } = await import('fflate')
const { openFile } = await import('ky/src/io/fileops/open.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'
const para = (style, text) =>
  `<w:p><w:pPr>${style ? `<w:pStyle w:val="${style}"/>` : ''}<w:bidi/></w:pPr><w:r><w:t>${text}</w:t></w:r></w:p>`
const style = (id, name, font = '') =>
  `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/>${font ? `<w:rPr><w:rFonts w:cs="${font}"/></w:rPr>` : ''}</w:style>`
const files = {
  '[Content_Types].xml': `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`,
  '_rels/.rels': `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`,
  'word/_rels/document.xml.rels': `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
  'word/styles.xml': `<?xml version="1.0" encoding="UTF-8"?><w:styles ${W}>${style('Normal', 'Normal')}${style('Q', 'ציטוט מהגמרא')}${style('R', 'פירוש', 'Guttman Rashi')}${style('X', 'משהו אחר')}${style('S', 'סעיף')}</w:styles>`,
  'word/document.xml': `<?xml version="1.0" encoding="UTF-8"?><w:document ${W}><w:body>${para('Normal', 'רגילה')}${para('Q', 'ציטוט')}${para('Q', 'עוד ציטוט')}${para('R', 'רש״י')}${para('X', 'אחר')}${para('S', 'סעיף')}</w:body></w:document>`
}
const bytes = zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)])))
const prev = app.prefs.docxOpen
app.prefs.docxOpen = 'convert'
app.prefs.styleMap = { סעיף: '' } // בחירה קודמת של המשתמש גוברת על ההצעה
await openFile(new File([bytes], 'סגנונות.docx'))
await w(300)
const o = {}
const rows = [...document.querySelectorAll('.style-map tr')].slice(1)
o.rows = rows.map(r => r.cells[0].textContent + '|' + r.cells[1].textContent + '|' + r.querySelector('select').value)
// המשתמש משנה: "משהו אחר" ← סיכום
rows.find(r => r.cells[0].textContent === 'משהו אחר').querySelector('select').value = 'summary'
;[...document.querySelectorAll('.docx-preview .btn.pri')].find(b => b.textContent.includes('המרה')).click()
await w(300)
o.styles = []
app.view.state.doc.forEach(n => o.styles.push(n.textContent + ':' + (n.attrs.style || '-')))
o.saved = app.prefs.styleMap
app.prefs.docxOpen = prev
app.prefs.styleMap = null
return o
