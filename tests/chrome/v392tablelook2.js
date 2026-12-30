// עיצוב טבלאות ב־Word: סגנון, גבולות, שוליים, כיוון, הזחה ואלכסונים נכתבים לקובץ וחוזרים בדיוק, וטבלה שנוצרה ב־Word
// (סגנון עם פסים וכותרת צבועה, בלי גבולות, משמאל לימין, קווים לתאים) נפתחת במראה שלה
const { app } = await import('ky/src/ctx.js')
const { exportDOCX } = await import('ky/src/io/export.js')
const { readDocx, zipParts } = await import('ky/src/io/docx.js')
const { example } = await import('ky/src/doc/examples.js')
const { schema } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const { zipSync, strToU8 } = await import('fflate')
const N = schema.nodes
const { bold, color } = schema.marks
const P = (t, marks) => N.paragraph.create({ id: newId() }, t ? schema.text(t, marks) : null)
const cell = (t, a, head) => N[head ? 'table_header' : 'table_cell'].create(a, P(t))
const row = (...cells) => N.table_row.create({ split: true }, cells)
const meta = example('writing').meta
const o = {}

const pack = async doc => new Uint8Array(await exportDOCX(doc, meta, {}).blob.arrayBuffer())
const text = async (bytes, part) => new TextDecoder().decode(await zipParts(bytes.buffer)('word/' + part, true))
const tablesOf = doc => doc.content.content.filter(n => n.type.name === 'table')
const looks = t => [
  Object.fromEntries(Object.entries(t.attrs).filter(([, v]) => v !== null)),
  t.content.content.map(r =>
    r.content.content.map(c => {
      const a = Object.entries(c.attrs).filter(([k, v]) => v !== null && !(/span$/.test(k) && v === 1))
      return Object.fromEntries(a)
    })
  )
]
const trip = async (...tables) => {
  const bytes = await pack(
    N.doc.create(
      null,
      tables.flatMap(t => [t, P('בין')])
    )
  )
  return { bytes, xml: await text(bytes, 'document.xml'), back: tablesOf((await readDocx(bytes.buffer)).doc) }
}
const compare = (tables, back) =>
  tables.map((t, i) =>
    JSON.stringify(looks(t)) === JSON.stringify(looks(back[i])) ? 'same' : [looks(t), looks(back[i])]
  )
const marksOf = t =>
  t
    .child(0)
    .child(0)
    .firstChild.firstChild?.marks.map(m => m.type.name)

// ---------- הלוך וחזור ----------
const grid = (attrs, cells = {}, head = false) =>
  N.table.create(
    attrs,
    [0, 1, 2, 3].map(r => row(...[0, 1, 2].map(c => cell('תא ' + r + c, cells['' + r + c], head && !r))))
  )
const styled = grid(
  { look: 'band-blue header total rows first' },
  { 21: { background: '#FFEEAA' }, 11: { background: 'transparent' } },
  true
)
const both = grid(
  { look: 'book header', borders: 'all' },
  { 11: { edges: { top: 'single 3 #c00000' } }, '01': { edges: { bottom: 'single 3 #c00000' } } }
)
const drawn = grid(
  { borders: 'outer' },
  {
    11: { edges: { end: 'dashed 1.5 #0000ff', down: 'single 0.5 #000000' }, pad: [2, 3, 2, 3] },
    12: { edges: { start: 'dashed 1.5 #0000ff' }, turn: 'up', valign: 'middle' },
    20: { turn: 'down', edges: { bottom: 'double 0.75 #008000' } },
    30: { edges: { top: 'double 0.75 #008000' } }
  }
)
const placed = grid({ dir: 'ltr', align: 'end', pad: [1, 4, 1, 2], borders: 'none' })
const moved = grid({ indent: 15, borders: 'horiz' })
const middle = grid({ align: 'center', dir: 'ltr', borders: 'inner' })
const tables = [styled, both, drawn, placed, moved, middle]
const { bytes, xml, back } = await trip(...tables)
o.trip = compare(tables, back)
const parts = xml.match(/<w:tbl>[\s\S]*?<\/w:tbl>/g)
o.props = parts.map(t =>
  /<w:tblPr>[\s\S]*?<\/w:tblPr>/
    .exec(t)[0]
    .replace(/<w:tblBorders>.*<\/w:tblBorders>/, m => `[${(m.match(/w:val="single"/g) || []).length}]`)
)
o.cells = {
  // הכותרת: רקע כהה, אותיות לבנות ומודגשות כתובים בתא עצמו
  header: [parts[0].includes('w:fill="1F4E79"'), /<w:b\/>[\s\S]*?<w:color w:val="FFFFFF"\/>/i.test(parts[0])],
  bands: (parts[0].match(/w:fill="DEEBF7"/g) || []).length,
  own: parts[0].includes('w:fill="FFEEAA"'),
  drawn: parts[2].match(/<w:tcPr>[\s\S]*?<\/w:tcPr>/g)[4]
}
o.style = /<w:style w:type="table"[^>]*>[\s\S]*?<\/w:style>/.exec(await text(bytes, 'styles.xml'))[0]
// האותיות של הסגנון לא נשארות סימונים בטקסט, וסימון של המשתמש נשאר
o.marks = marksOf(back[0])
const mine = N.table.create({ look: 'plain header' }, [
  row(N.table_cell.create(null, P('א', [color.create({ color: '#8a1c1c' })]))),
  row(N.table_cell.create(null, P('ב', [bold.create()])))
])
const kept = (await trip(mine)).back[0]
o.marksKept = [0, 1].map(r =>
  kept
    .child(r)
    .child(0)
    .firstChild.firstChild.marks.map(m => m.type.name)
)
// תאים ממוזגים: הקו התחתון נכתב לחלק האחרון של התא
const tall = N.table.create(null, [
  row(cell('גבוה', { rowspan: 2, edges: { bottom: 'single 3 #ff0000' } }), cell('ב')),
  row(cell('ג')),
  row(cell('ד', { edges: { top: 'single 3 #ff0000' } }), cell('ה'))
])
o.merged = compare([tall], (await trip(tall)).back)
// טבלה רגילה נכתבת כמו קודם, בלי שום תוספת
const usual = (await trip(grid(null))).xml
o.usual = ['w:tcBorders', 'w:tblStyle', 'w:tblLook', 'w:tblInd', 'w:tcMar', 'w:tblCellMar'].filter(tag =>
  usual.includes(tag)
)

// ---------- טבלאות שנוצרו ב־Word ----------
const wp = t => `<w:p><w:r><w:t>${t}</w:t></w:r></w:p>`
const wc = (t, pr = '') => `<w:tc><w:tcPr><w:tcW w:w="0" w:type="auto"/>${pr}</w:tcPr>${wp(t)}</w:tc>`
const wt = (pr, rows) =>
  `<w:tbl><w:tblPr>${pr}<w:tblW w:w="5000" w:type="pct"/></w:tblPr><w:tblGrid><w:gridCol w:w="3000"/><w:gridCol w:w="3000"/></w:tblGrid>${rows
    .map(r => `<w:tr>${r.join('')}</w:tr>`)
    .join('')}</w:tbl>`
const area = (type, fill, extra = '') =>
  `<w:tblStylePr w:type="${type}">${extra}<w:tcPr><w:tcBorders><w:bottom w:val="single" w:sz="12" w:color="123456"/></w:tcBorders><w:shd w:val="clear" w:color="auto" w:fill="${fill}"/></w:tcPr></w:tblStylePr>`
const wordStyles = `<w:style w:type="table" w:styleId="TableGrid"><w:name w:val="Table Grid"/><w:tblPr><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(s => `<w:${s} w:val="single" w:sz="4" w:space="0" w:color="auto"/>`).join('')}</w:tblBorders><w:tblCellMar><w:left w:w="108" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>
<w:style w:type="table" w:styleId="Fancy"><w:name w:val="Fancy"/><w:basedOn w:val="TableGrid"/><w:tblPr><w:tblStyleRowBandSize w:val="1"/></w:tblPr>${area('firstRow', '222222', '<w:rPr><w:b/><w:color w:val="FFFFFF"/></w:rPr>')}${area('band1Horz', 'EEEEEE')}</w:style>`
const look =
  '<w:tblLook w:val="04A0" w:firstRow="1" w:lastRow="0" w:firstColumn="0" w:lastColumn="0" w:noHBand="0" w:noVBand="1"/>'
const abc = [
  [wc('א'), wc('ב')],
  [wc('ג'), wc('ד')],
  [wc('ה'), wc('ו')]
]
const files = {}
const reader = zipParts(bytes.buffer)
for (const name of reader.names()) files[name] = await reader(name, true)
const foreign = [
  wt('<w:tblStyle w:val="TableGrid"/><w:bidiVisual/>', abc),
  wt('<w:tblStyle w:val="Fancy"/><w:bidiVisual/>', abc).replace('</w:tblPr>', look + '</w:tblPr>'),
  wt('<w:bidiVisual/>', abc),
  wt('<w:tblStyle w:val="TableGrid"/>', abc),
  wt('<w:tblStyle w:val="TableGrid"/><w:bidiVisual/>', [
    [
      wc('א', '<w:tcBorders><w:top w:val="nil"/><w:left w:val="double" w:sz="6" w:color="FF0000"/></w:tcBorders>'),
      wc('ב')
    ],
    [wc('ג', '<w:tcMar><w:top w:w="284" w:type="dxa"/></w:tcMar><w:textDirection w:val="btLr"/>'), wc('ד')]
  ])
]
files['word/document.xml'] = strToU8(
  (await text(bytes, 'document.xml')).replace(
    /<w:body>[\s\S]*?(<w:sectPr[\s\S]*<\/w:body>)/,
    (_, end) => '<w:body>' + foreign.map(t => t + wp('בין')).join('') + end
  )
)
files['word/styles.xml'] = strToU8((await text(bytes, 'styles.xml')).replace('</w:styles>', wordStyles + '</w:styles>'))
for (const name of Object.keys(files)) if (/customXml/i.test(name)) delete files[name]
const opened = tablesOf((await readDocx(zipSync(files).buffer)).doc)
o.foreign = opened.map(looks)
o.foreignInk = [marksOf(opened[0]), marksOf(opened[1])]
return o
