// עריכה במסמך Word שומרת את מה שלא נגעו בו: שדה, סימנייה, קישור, הערת מגיה, פקד תוכן וסוף מקטע. בכל מקרה פעולה אחת,
// והפלט הוא מה שכל פסקה בקובץ מחזיקה אחריה
const { zipSync, strToU8 } = await import('fflate')
const { TextSelection } = await import('prosemirror-state')
const { zipParts } = await import('ky/src/io/docx.js')
const { writeWordDocx } = await import('ky/src/word/wordmode.js')
const { runCommand } = await import('ky/src/commands.js')
const { schema } = await import('ky/src/doc/schema.js')
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
  OFFICE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
  PACKAGE = 'http://schemas.openxmlformats.org/package/2006/'
const TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.'
const run = (inner, look = '') => `<w:r><w:rPr>${look}<w:rtl/></w:rPr>${inner}</w:r>`,
  text = (t, look) => run(`<w:t xml:space="preserve">${t}</w:t>`, look),
  char = type => `<w:r><w:fldChar w:fldCharType="${type}"/></w:r>`,
  field = (code, shown) =>
    char('begin') + `<w:r><w:instrText> ${code} </w:instrText></w:r>` + char('separate') + text(shown) + char('end'),
  mark = (id, name, inner) => `<w:bookmarkStart w:id="${id}" w:name="${name}"/>${inner}<w:bookmarkEnd w:id="${id}"/>`,
  link = (name, inner) => `<w:hyperlink w:anchor="${name}">${inner}</w:hyperlink>`,
  control = (id, inner) =>
    `<w:sdt><w:sdtPr><w:id w:val="${id}"/></w:sdtPr><w:sdtContent>${inner}</w:sdtContent></w:sdt>`,
  para = (inner, props = '') => `<w:p><w:pPr>${props}</w:pPr>${inner}</w:p>`
const PAGE = '<w:r><w:br w:type="page"/></w:r>',
  SIZE = '<w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/>'
const BODY =
  para(text('ענן גשם שלג ') + mark(1, 'אגם', text('נחל ')) + field('REF אגם', 'נחל') + text(' ברד רוח'), '<w:bidi/>') +
  para(text('ארז אורן '), `<w:kinsoku w:val="0"/><w:bidi/><w:sectPr>${SIZE}</w:sectPr>`) +
  para(text('תות ') + control(7, text('תפוח אגס')) + text(' רימון'), '<w:bidi/>') +
  para(
    `<w:commentRangeStart w:id="5"/>${text('זית ')}${field('PAGE', '4')}<w:commentRangeEnd w:id="5"/><w:r><w:commentReference w:id="5"/></w:r>` +
      text(' גפן') +
      PAGE +
      mark(2, 'הר', text('תאנה ')) +
      link('אגם', text('חיטה ')) +
      text('שעורה'),
    '<w:bidi/>'
  ) +
  // המעבר עומד בתוך ריצה אחת
  `<w:p><w:pPr><w:bidi/></w:pPr><w:r><w:rPr><w:rtl/></w:rPr><w:t>סלע</w:t><w:br w:type="page"/><w:t>אבן</w:t></w:r>${mark(3, 'חול', text(' חצץ'))}</w:p>` +
  para(text('נטוי', '<w:i w:val="0"/><w:iCs w:val="0"/>'), '<w:bidi/>')
const FILE = zipSync({
  '[Content_Types].xml': strToU8(
    `<Types xmlns="${PACKAGE}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="${TYPE}document.main+xml"/><Override PartName="/word/comments.xml" ContentType="${TYPE}comments+xml"/></Types>`
  ),
  '_rels/.rels': strToU8(
    `<Relationships xmlns="${PACKAGE}relationships"><Relationship Id="rId1" Type="${OFFICE}/officeDocument" Target="word/document.xml"/></Relationships>`
  ),
  'word/_rels/document.xml.rels': strToU8(
    `<Relationships xmlns="${PACKAGE}relationships"><Relationship Id="rId1" Type="${OFFICE}/comments" Target="comments.xml"/></Relationships>`
  ),
  'word/comments.xml': strToU8(
    `<w:comments xmlns:w="${W}"><w:comment w:id="5" w:author="מגיה"><w:p><w:r><w:t>לבדוק</w:t></w:r></w:p></w:comment></w:comments>`
  ),
  'word/document.xml': strToU8(
    `<w:document xmlns:w="${W}"><w:body>${BODY}<w:sectPr>${SIZE}</w:sectPr></w:body></w:document>`
  )
})

await F.openFile(new File([FILE], 'שמירה.docx'))
await new Promise(r => setTimeout(r, 400))
const view = app.view,
  first = view.state.doc

/** מה שיש בכל פסקה בקובץ: הטקסט, ובסוגריים מה שעומד סביבו */
const show = node => {
  const name = node.localName,
    inner = () => [...node.children].map(show).join(''),
    value = key => node.getAttributeNS(W, key)
  if (name === 't') return node.textContent
  if (name === 'br') return value('type') === 'page' ? '⏎' : ''
  if (name === 'fldChar') return { begin: '{', separate: ':', end: '}' }[value('fldCharType')]
  if (name === 'instrText') return node.textContent.trim()
  if (name === 'bookmarkStart') return '[' + value('name') + ' '
  if (name === 'bookmarkEnd') return ']'
  if (name === 'commentRangeStart') return '<'
  if (name === 'commentRangeEnd') return '>'
  if (name === 'hyperlink') return '(' + value('anchor') + ' ' + inner() + ')'
  if (name === 'sdt') return '«' + inner() + '»'
  if (name === 'i') return value('val') === '0' ? '/' : ''
  if (name === 'kinsoku') return 'K '
  if (name === 'sectPr') return '§ '
  return inner()
}
const saved = async (pkg = app.tab.wordPkg) => {
  const { bytes } = await writeWordDocx(view.state.doc, app.tab.meta, pkg),
    xml = new TextDecoder().decode(await zipParts(bytes.slice().buffer)('word/document.xml', true)),
    root = new DOMParser().parseFromString(xml, 'application/xml')
  return [...root.getElementsByTagNameNS(W, 'body')[0].children].map(show)
}
const at = word => {
  let found = -1
  view.state.doc.descendants((n, pos) => {
    if (found < 0 && n.isText && n.text.includes(word)) found = pos + n.text.indexOf(word)
  })
  return found
}
const whole = await saved()
/** רק הפסקאות שהשתנו */
const after = async (edit, pkg) => {
  await edit()
  const now = await saved(pkg)
  let from = 0,
    end = 0
  while (from < now.length && now[from] === whole[from]) from++
  while (end < now.length - from && now.at(-1 - end) === whole.at(-1 - end)) end++
  view.dispatch(view.state.tr.replaceWith(0, view.state.doc.content.size, first.content))
  return now.slice(from, now.length - end)
}
const change = make => () => view.dispatch(make(view.state.tr))
const command =
  (name, from, to = from) =>
  () => {
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, from, to)))
    return runCommand(name)
  }
const blockAt = word => view.state.doc.resolve(at(word)).before(1)

const old = JSON.parse(JSON.stringify(app.tab.wordPkg))
for (const part of Object.values(old.parted)) delete part.records

return {
  whole,
  // מעבר עמוד, טור או קו באמצע פסקה: מה שאחריו עובר עם השדה והסימנייה שלו
  pageInside: await after(command('page_break', at('גשם'))),
  twoInside: await after(async () => {
    await command('page_break', at('ברד'))()
    await command('column_break', at('גשם'))()
  }),
  // הפסקה האחרונה של מקטע
  indent: await after(command('first_indent', at('ארז') + 1)),
  endSection: await after(command('page_break', at('אורן'))),
  // Enter ליד פקד תוכן ובתוכו
  beforeControl: await after(change(tr => tr.split(at('תפוח')))),
  insideControl: await after(change(tr => tr.split(at('אגס')))),
  // פסקה שיש בה מעבר עמוד בקובץ עצמו
  letterBefore: await after(change(tr => tr.insertText('ה', at('גפן')))),
  letterAfter: await after(change(tr => tr.insertText('ה', at('שעורה')))),
  letterInRun: await after(change(tr => tr.insertText('ה', at('אבן')))),
  bold: await after(change(tr => tr.addMark(at('גפן'), at('גפן') + 3, schema.marks.bold.create()))),
  enter: await after(change(tr => tr.split(at('גפן')))),
  centerPart: await after(command('align_center', at('חיטה'))),
  pageGone: await after(change(tr => tr.delete(blockAt('תאנה') - 1, blockAt('תאנה')).join(blockAt('תאנה') - 1))),
  joinNext: await after(change(tr => tr.join(view.state.doc.resolve(at('נטוי')).before(1)))),
  // טיוטה מגרסה קודמת: בלי הרשומות של החלקים נשמר הטקסט
  oldDraft: await after(
    change(tr => tr.insertText('ה', at('שעורה'))),
    old
  ),
  // נטוי שכובה מול הסגנון
  bigger: await after(change(tr => tr.addMark(at('נטוי'), at('נטוי') + 4, schema.marks.size.create({ pt: 20 }))))
}
