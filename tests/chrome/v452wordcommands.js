// מסמך Word פתוח: מה שפקודה עשתה על המסך נשמר בקובץ, ומה שהיה בו נשאר. עיצוב של שדה ושל פקד שקשור לנתונים, עיצוב פסקה שיש
// בה מעבר עמוד, סגנון כותרת על טקסט עם גודל משלו, הגדלת סוגריים, הערה שהופכת לסוגריים, ומספור שמתחיל מחדש
const { zipSync, strToU8 } = await import('fflate')
const { TextSelection } = await import('prosemirror-state')
const { undo } = await import('prosemirror-history')
const { readDocx, zipParts } = await import('ky/src/io/docx.js')
const { writeWordDocx } = await import('ky/src/word/wordmode.js')
const { runCommand } = await import('ky/src/commands.js')
const { notesToBrackets, scaleBrackets } = await import('ky/src/editor/notes/brackets.js')
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
  OFFICE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
  PACKAGE = 'http://schemas.openxmlformats.org/package/2006/',
  TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.'
const size = n => `<w:sz w:val="${n}"/><w:szCs w:val="${n}"/>`,
  text = (t, look = '') => `<w:r><w:rPr>${look}<w:rtl/></w:rPr><w:t xml:space="preserve">${t}</w:t></w:r>`,
  char = type => `<w:r><w:fldChar w:fldCharType="${type}"/></w:r>`,
  field = (code, shown) =>
    char('begin') +
    `<w:r><w:instrText> ${code} </w:instrText></w:r>` +
    (shown ? char('separate') + text(shown) : '') +
    char('end'),
  para = (inner, props = '') => `<w:p><w:pPr>${props}</w:pPr>${inner}</w:p>`,
  RTL = '<w:bidi/>',
  ITEM = '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr><w:bidi/>'
const BODY =
  para(text('תות ') + `<w:fldSimple w:instr=" AUTHOR ">${text('כותב הספר')}</w:fldSimple>` + text(' רימון'), RTL) +
  para(
    `<w:sdt><w:sdtPr><w:id w:val="7"/><w:dataBinding w:xpath="/a" w:storeItemID="{1}"/></w:sdtPr><w:sdtContent>${text('נתון קשור')}</w:sdtContent></w:sdt>` +
      text(' ענן'),
    RTL
  ) +
  para(text('לפני המעבר') + '<w:r><w:br w:type="page"/></w:r>' + text('אחרי המעבר'), RTL + '<w:jc w:val="both"/>') +
  para(text('פרק חדש ', size(26)) + text('גדול', size(40)), RTL) +
  para(text('אגם (נחל) ים', size(26)), RTL) +
  para(
    text('ר', '<w:position w:val="-17"/>' + size(225)),
    '<w:keepNext/><w:framePr w:dropCap="drop" w:lines="4" w:wrap="around" w:vAnchor="text" w:hAnchor="text"/>' + RTL
  ) +
  para(text('וח גשם'), RTL) +
  para(text('מקור') + '<w:r><w:footnoteReference w:id="1"/></w:r>' + text(' סוף'), RTL) +
  para(text('ארז'), ITEM) +
  para(text('אורן'), ITEM) +
  para(text('ברוש'), ITEM) +
  `<w:tbl><w:tblPr><w:tblW w:w="0" w:type="auto"/></w:tblPr><w:tblGrid><w:gridCol w:w="4000"/></w:tblGrid><w:tr><w:tc><w:tcPr><w:tcW w:w="4000" w:type="dxa"/></w:tcPr>${para(text('בתוך תא'), RTL)}</w:tc></w:tr></w:tbl>` +
  para('', RTL)
const note = (id, inner) => `<w:footnote w:id="${id}">${inner}</w:footnote>`
const part = (name, type) => `<Override PartName="/word/${name}.xml" ContentType="${TYPE}${type}+xml"/>`,
  rel = (id, name) => `<Relationship Id="${id}" Type="${OFFICE}/${name}" Target="${name}.xml"/>`
const FILE = zipSync({
  '[Content_Types].xml': strToU8(
    `<Types xmlns="${PACKAGE}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${part('document', 'document.main')}${part('styles', 'styles')}${part('numbering', 'numbering')}${part('footnotes', 'footnotes')}</Types>`
  ),
  '_rels/.rels': strToU8(
    `<Relationships xmlns="${PACKAGE}relationships"><Relationship Id="rId1" Type="${OFFICE}/officeDocument" Target="word/document.xml"/></Relationships>`
  ),
  'word/_rels/document.xml.rels': strToU8(
    `<Relationships xmlns="${PACKAGE}relationships">${rel('rId1', 'styles')}${rel('rId2', 'numbering')}${rel('rId3', 'footnotes')}</Relationships>`
  ),
  'word/styles.xml': strToU8(
    `<w:styles xmlns:w="${W}"><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:rPr>${size(26)}</w:rPr></w:style><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:pPr><w:outlineLvl w:val="0"/></w:pPr><w:rPr>${size(44)}</w:rPr></w:style></w:styles>`
  ),
  'word/numbering.xml': strToU8(
    `<w:numbering xmlns:w="${W}"><w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>`
  ),
  'word/footnotes.xml': strToU8(
    `<w:footnotes xmlns:w="${W}">${note(1, para('<w:r><w:footnoteRef/></w:r>' + text(' הערה על ', size(18)) + field('XE "מגדל"') + text('המגדל הגבוה')))}</w:footnotes>`
  ),
  'word/document.xml': strToU8(
    `<w:document xmlns:w="${W}" xmlns:r="${OFFICE}"><w:body>${BODY}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr></w:body></w:document>`
  )
})

await F.openFile(new File([FILE], 'פקודות.docx'))
await new Promise(r => setTimeout(r, 400))
const view = app.view,
  first = view.state.doc,
  meta = JSON.stringify(app.tab.meta)

/** הטקסט, ולפניו מה שעומד סביבו: * מודגש, / נטוי, מספר הוא הגודל, ובסוגריים מסולסלים שדה */
const show = node => {
  const name = node.localName,
    inner = () => [...node.children].map(show).join(''),
    value = key => node.getAttributeNS(W, key)
  if (name === 't') return node.textContent
  if (name === 'br') return '⏎'
  if (name === 'fldChar') return { begin: '{', separate: ':', end: '}' }[value('fldCharType')]
  if (name === 'instrText') return node.textContent.trim()
  if (name === 'fldSimple') return '{' + value('instr').trim() + '|' + inner() + '}'
  if (name === 'sdt') return '«' + inner() + '»'
  if (name === 'b') return '*'
  if (name === 'i') return '/'
  if (name === 'sz') return value('val') / 2 + ' '
  if (name === 'pStyle' || name === 'jc') return value('val') + ' > '
  if (name === 'numId') return '#' + value('val') + ' '
  if (name === 'footnoteReference') return '[הערה]'
  return inner()
}
const saved = async () => {
  const { bytes } = await writeWordDocx(view.state.doc, app.tab.meta, app.tab.wordPkg),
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
/** הפסקאות שהשתנו בקובץ, והאם ביטול אחד מחזיר את המסמך, את ההגדרות ואת הקובץ */
const after = async edit => {
  await edit()
  const now = await saved()
  let from = 0,
    end = 0
  while (from < now.length && now[from] === whole[from]) from++
  while (end < now.length - from && now.at(-1 - end) === whole.at(-1 - end)) end++
  undo(view.state, view.dispatch)
  const back =
    view.state.doc.eq(first) &&
    JSON.stringify(app.tab.meta) === meta &&
    JSON.stringify(await saved()) === JSON.stringify(whole)
  return [...now.slice(from, now.length - end), back ? 'הכול חזר' : 'לא חזר']
}
const command =
  (name, word, length = 0) =>
  async () => {
    const pos = at(word)
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, pos, pos + length)))
    await runCommand(name)
  }
/** הבלוק שבו המילה עומדת בעורך */
const blockOf = word => {
  const { parent } = view.state.doc.resolve(at(word))
  return [parent.type.name, parent.attrs.level ?? null].join(' ')
}

/** הצד של הטבלה שמשמאל לימין אחרי פתיחה מחדש */
const tableSide = async () => {
  const { bytes } = await writeWordDocx(view.state.doc, app.tab.meta, app.tab.wordPkg),
    { doc } = await readDocx(bytes.slice().buffer, { word: true })
  return doc.children.find(n => n.type.name === 'table').attrs.align
}
const sides = []

const cap = view.state.doc.nodeAt(at('ר')) && first.children.find(n => n.attrs.cap)
return {
  whole,
  simpleField: await after(command('mark_bold', 'כותב הספר', 9)),
  boundControl: await after(command('mark_italic', 'נתון קשור', 9)),
  // פסקה שיש בה מעבר עמוד: העיצוב של החלק שלפניו, ושל החלק שאחריו
  beforeBreak: await after(command('align_center', 'לפני')),
  afterBreak: await after(command('align_center', 'אחרי')),
  // סגנון כותרת: הגודל שהיה כמו הסגנון הקודם יורד, וגודל אחר נשאר. הכותרת מוכרת מיד
  heading: await after(async () => {
    await command('h1', 'פרק')()
    whole.block = blockOf('פרק')
  }),
  headingBlock: whole.block,
  headingInCell: await after(command('h1', 'בתוך')),
  brackets: await after(() => scaleBrackets(['round'], 10)),
  capSize: cap.firstChild.marks.map(m => m.type.name + ' ' + (m.attrs.pt ?? '')),
  // שדה של המפתח, שאינו נראה בהערה, עובר עם הטקסט שלה
  noteToBrackets: await after(() =>
    notesToBrackets(
      'round',
      view.state.doc
        .resolve(0)
        .doc.children.flatMap(n => n.children)
        .find(n => n.type.name === 'note').attrs.sys
    )
  ),
  tableSide: [
    await tableSide(),
    ...(await after(async () => {
      await command('table_align_start', 'בתוך')()
      sides.push(view.state.doc.children.find(n => n.type.name === 'table').attrs.align, await tableSide())
    })),
    ...sides
  ],
  restart: await after(command('list_restart', 'אורן'))
}
