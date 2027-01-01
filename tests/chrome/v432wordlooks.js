// סגנונות טבלה במסמך Word: הטבלה מפנה לסגנון מלא ב־styles.xml והתאים נשארים נקיים, והקובץ שנפתח שוב מראה אותו דבר –
// עם כל סגנון וכל אפשרות, עם גבולות ורקע שנקבעו לתאים, ועם שורות שנוספו. גם קובץ של רושם שהמראה כתוב בו בתאים
const { app } = await import('ky/src/ctx.js')
const { runCommand } = await import('ky/src/commands.js')
const F = await import('ky/src/io/fileops.js')
const { openWord } = await import('ky/src/io/fileops/open.js')
const { readDocx, zipParts } = await import('ky/src/io/docx.js')
const { exportDOCX } = await import('ky/src/io/export/docx.js')
const { writeWordDocx } = await import('ky/src/word/wordmode.js')
const { applyLook } = await import('ky/src/commands/tablestyles.js')
const { LOOKS, LOOK_PARTS } = await import('ky/src/doc/tablelooks.js')
const { tableFaces } = await import('ky/src/doc/tableface.js')
const { TableGrid } = await import('ky/src/doc/tablegrid.js')
const { cellSelection } = await import('ky/src/editor/cellselection.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { TextSelection } = await import('prosemirror-state')
const o = {}
const src = Uint8Array.from(atob(window.FIXW['tables.docx']), c => c.charCodeAt(0))
const open = async (bytes, name) => {
  await F.openFile(new File([bytes], name))
  await settle(800)
}
const view = () => app.view
const part = async (bytes, name) => new TextDecoder().decode(await zipParts(bytes.slice().buffer)(name, true))
const save = async () => (await writeWordDocx(view().state.doc, app.meta, app.tab.wordPkg)).bytes
// הטבלה הרגילה, בלי תאים ממוזגים
const plain = doc => doc.children.find(n => n.type.name === 'table' && n.textContent.includes('ט1'))
const place = text => {
  let at = null
  view().state.doc.descendants((n, pos) => {
    if (at === null && /^table_(cell|header)$/.test(n.type.name) && n.textContent === text) at = pos
  })
  return at
}
const caret = text =>
  view().dispatch(view().state.tr.setSelection(TextSelection.create(view().state.doc, place(text) + 2)))
const change = (text, attrs) => {
  const pos = place(text)
  view().dispatch(view().state.tr.setNodeMarkup(pos, null, { ...view().state.doc.nodeAt(pos).attrs, ...attrs }))
}
const setTable = attrs => {
  let at = null
  view().state.doc.forEach((n, pos) => n === plain(view().state.doc) && (at = pos))
  view().dispatch(view().state.tr.setNodeMarkup(at, null, { ...view().state.doc.nodeAt(at).attrs, ...attrs }))
}
// מה שרואים: הקווים, הרקע והאותיות של כל תא, וההדגשות שבטקסט
const seen = table => {
  const grid = new TableGrid(table),
    faces = tableFaces(table, grid)
  return JSON.stringify([
    table.attrs.look,
    grid.cells.map(cell => {
      const { lines, fill, ink, bold } = faces?.get(cell) || {},
        own = cell.node.attrs.background
      return [
        cell.node.textContent,
        lines || table.attrs.borders,
        (own === 'transparent' ? null : own?.toLowerCase()) || (own ? null : fill) || null,
        ink,
        bold
      ]
    })
  ])
}
// [נפתח אותו דבר כמסמך Word, ובקריאה הרגילה של רושם]
const same = async bytes => {
  bytes ||= await save()
  const now = seen(plain(view().state.doc))
  return [
    now === seen(plain((await readDocx(bytes.slice().buffer, { word: true })).doc)),
    now === seen(plain((await readDocx(bytes.slice().buffer)).doc))
  ]
}
const tableXml = async bytes =>
  (await part(bytes, 'word/document.xml')).match(/<w:tbl>[\s\S]*?<\/w:tbl>/g).find(t => t.includes('ט1'))

await open(src, 'tables.docx')
const start = view().state.doc
const back = () => {
  for (let i = 0; i < 50 && !view().state.doc.eq(start); i++) runCommand('undo')
}

// סגנון אחד: מה נכתב בקובץ
caret('ט1')
applyLook('band-blue')
{
  const bytes = await save(),
    xml = await tableXml(bytes),
    styles = await part(bytes, 'word/styles.xml')
  o.head = /<w:tblPr>[\s\S]*?<\/w:tblPr>/.exec(xml)[0]
  o.cell = /<w:tcPr>[\s\S]*?<\/w:tcPr>/.exec(xml)[0]
  o.style = /<w:style [^>]*RoshemTable_band-blue[\s\S]*?<\/w:style>/.exec(styles)[0]
  o.valid = ![xml, styles].some(x =>
    new DOMParser()
      .parseFromString(x.includes('<w:styles') ? x : `<a xmlns:w="w">${x}</a>`, 'application/xml')
      .querySelector('parsererror')
  )
  o.first = await same(bytes)
  // ריווח הפסקאות של הסגנון: בעורך, ובקובץ שנקרא שוב
  o.gaps = [view().state.doc, (await readDocx(bytes.slice().buffer, { word: true })).doc].map(d => plain(d).attrs.gaps)

  // הקובץ שנשמר נפתח ונערך: בלי נגיעה הטבלה זהה, ושורה שנוספה מקבלת את הפסים
  await open(bytes, 'looks.docx')
  const again = await save()
  o.untouched = [(await tableXml(again)) === xml, (await part(again, 'word/styles.xml')) === styles]
  caret('ט2')
  runCommand('table_row')
  runCommand('table_opt_total')
  o.edited = await same()
  change('ח2', { background: 'transparent' })
  change('ט3', { background: '#ffff00', edges: { bottom: 'double 1 #ff0000', down: 'single 1 #000000' } })
  o.cells = await same()
  caret('ט2')
  runCommand('table_look_clear')
  o.cleared = [/tblStyle |tblLook |<w:shd/.test(await tableXml(await save())), await same()]
}

// כל הסגנונות, עם אפשרויות מקריות, עם גבולות לכל הטבלה ועם שתי שורות כותרת
await open(src, 'tables.docx')
{
  let seed = 7
  const rnd = n => (seed = (seed * 48271) % 2147483647) % n
  const wrong = []
  for (const { id } of LOOKS)
    for (const borders of [null, ['all', 'outer', 'none', 'horiz'][rnd(4)]]) {
      const look = [id, ...LOOK_PARTS.filter(() => rnd(2))].join(' ')
      setTable({ look, borders })
      const result = await same()
      if (result.includes(false)) wrong.push([look, borders, result])
    }
  o.all = wrong
  const headers = view().state.tr
  for (const text of ['ח1', 'ט1', 'י1', 'ח2', 'ט2', 'י2'])
    headers.setNodeMarkup(place(text), view().state.schema.nodes.table_header)
  view().dispatch(headers)
  setTable({ look: 'band-wine header rows', borders: null })
  o.heads = await same()
}

// קובץ שרושם ייצא: המראה כתוב בתאים ובאותיות. הוספת שורה וניקוי לא משאירים ממנו שאריות
{
  const made = (await readDocx(src.slice().buffer)).doc,
    meta = newDocMeta()
  const styled = made.type.create(
    made.attrs,
    made.children
      .filter(n => n.type.name !== 'table' || n === plain(made))
      .map(n => (n.type.name === 'table' ? n.type.create({ ...n.attrs, look: 'band-blue header rows' }, n.content) : n))
  )
  const exported = new Uint8Array(await exportDOCX(styled, meta, {}).blob.arrayBuffer())
  await openWord(new File([exported], 'export.docx'))
  await settle(800)
  o.exported = [plain(view().state.doc).attrs.look, await same()]
  caret('ט1')
  runCommand('table_row')
  o.exportedRow = await same()
  caret('ט1')
  runCommand('table_look_clear')
  const inks = []
  plain(view().state.doc).descendants(n => void (n.isText && inks.push(...n.marks.map(m => m.type.name))))
  o.exportedClear = [inks.filter(name => name === 'color'), await same()]
}
o.errors = app.errors.length
return o
