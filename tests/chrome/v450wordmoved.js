// מסמך Word פתוח: טקסט שנגזר והודבק במקום אחר נשאר בקובץ עם השדה, הקישור והסימנייה שלו, עריכה בתוך שדה פשוט משאירה אותו שדה,
// ותוכן עניינים נשאר כזה כשהשורות שבקצה שלו מועברות או נמחקות
const { zipSync, strToU8 } = await import('fflate')
const { TextSelection } = await import('prosemirror-state')
const { zipParts } = await import('ky/src/io/docx.js')
const { writeWordDocx } = await import('ky/src/word/wordmode.js')
const { runCommand } = await import('ky/src/commands.js')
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
const row = (title, before = '', after = '') =>
  para(before + link('אגם', text(title + ' ') + field('PAGEREF אגם', '7')) + after, '<w:bidi/>')
const ruby = `<w:r><w:rPr><w:rtl/></w:rPr><w:ruby><w:rubyPr><w:hps w:val="10"/></w:rubyPr><w:rt>${text('מעל')}</w:rt><w:rubyBase>${text('מילים')}</w:rubyBase></w:ruby></w:r>`
const BODY =
  para(
    text('ענן גשם ') +
      mark(1, 'אגם', text('נחל ')) +
      field('REF אגם', 'נהר') +
      text(' ברד ') +
      link('אגם', text('רוח ים')),
    '<w:bidi/>'
  ) +
  para(text('ארז אורן'), '<w:bidi/>') +
  para(
    text('תות ') + `<w:fldSimple w:instr=" AUTHOR ">${text('כותב הספר')}</w:fldSimple>` + text(' רימון'),
    '<w:bidi/>'
  ) +
  para(text('תוכן'), '<w:bidi/>') +
  row('דקל', char('begin') + '<w:r><w:instrText> TOC </w:instrText></w:r>' + char('separate')) +
  row('ברוש') +
  row('אלון', '', char('end')) +
  para(text('סוף'), '<w:bidi/>') +
  para(text('שלג ') + ruby + text(' חול'), '<w:bidi/>')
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
  if (name === 'fldSimple') return '{' + value('instr').trim() + '|' + inner() + '}'
  if (name === 'bookmarkStart') return '[' + value('name') + ' '
  if (name === 'bookmarkEnd') return ']'
  if (name === 'commentRangeStart') return '<'
  if (name === 'commentRangeEnd') return '>'
  if (name === 'hyperlink') return '(' + value('anchor') + ' ' + inner() + ')'
  if (name === 'sdt') return '«' + inner() + '»'
  if (name === 'i') return value('val') === '0' ? '/' : ''
  if (name === 'kinsoku') return 'K '
  if (name === 'sectPr') return '§ '
  if (name === 'ruby') return [...node.children].slice(1).map(show).join('/')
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
/** גזירה מ־from עד to והדבקה במקום של מילה, כמו מהלוח */
const cutTo = (from, to, word) => () => {
  const { dom } = view.serializeForClipboard(TextSelection.create(view.state.doc, from, to).content())
  view.dispatch(view.state.tr.delete(from, to))
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, at(word))))
  view.pasteHTML(dom.innerHTML)
}
const blockAt = word => view.state.doc.resolve(at(word)).before(1)

const end = word => at(word) + word.length

return {
  whole,
  // גזירה של חלק מפסקה: לתוך פסקה אחרת, לפסקה חדשה, ובאותה פסקה
  intoOther: await after(cutTo(at('נחל'), end('ברד'), 'אורן')),
  wholeBlock: await after(cutTo(blockAt('ענן'), blockAt('ארז'), 'סוף')),
  halfMoved: await after(async () => {
    view.dispatch(view.state.tr.split(at('נחל')))
    await command('move_down', at('נחל'))()
  }),
  sameBlock: await after(cutTo(at('רוח') - 1, end('ים'), ' נחל')),
  // העתקה, והקלדה של אותה מילה: המקור נשאר, והחדש הוא טקסט
  copied: await after(change(tr => tr.insert(at('אורן'), view.state.doc.slice(at('נחל'), end('ברד')).content))),
  typed: await after(change(tr => tr.insertText('נחל', at('אורן')))),
  // בתוך שדה פשוט
  inField: await after(change(tr => tr.insertText('ם', at('הספר')))),
  fieldCut: await after(change(tr => tr.delete(at('כותב'), at('הספר')))),
  fieldGone: await after(change(tr => tr.delete(at('כותב'), end('הספר')))),
  // השורות שבקצה של תוכן העניינים
  firstDown: await after(command('move_down', at('דקל'))),
  lastUp: await after(command('move_up', at('אלון'))),
  lastOut: await after(command('move_down', at('אלון'))),
  titleIn: await after(command('move_down', at('תוכן'))),
  firstGone: await after(change(tr => tr.delete(blockAt('דקל'), blockAt('ברוש')))),
  lastGone: await after(change(tr => tr.delete(blockAt('אלון'), blockAt('סוף')))),
  // מדריך פונטי: אובייקט אחד, ואות בכל מקום בפסקה, חלוקה והעברה משאירים אותו שלם
  rubyShown: view.dom.querySelector('.wo-ruby')?.innerHTML,
  rubyText: first.lastChild.textContent,
  rubyLetters: await (async () => {
    const all = []
    for (let pos = at('שלג'); pos <= end('חול'); pos++)
      all.push(...(await after(change(tr => tr.insertText('ת', pos)))))
    return all
  })(),
  rubySplit: await after(change(tr => tr.split(at(' חול')))),
  rubyMoved: await after(cutTo(at('שלג') + 2, at(' חול'), 'אורן')),
  rubyGone: await after(change(tr => tr.delete(at(' חול') - 1, at(' חול'))))
}
