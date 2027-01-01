// מסמך Word שנפתח ונשמר בלי עריכה חוזר כמו שהיה: פקדי תוכן שסביב פסקאות, פסקה שיש בה רק מעבר עמוד, כותרת ומעבר עמוד
// בתוך תא, חריגות של שורה ממראה הטבלה, סימניות בין שורות, וסוף מקטע בפסקה שמעבר עמוד מחלק. ואחרי עריכה – מה שנשאר מהם
const { zipSync, strToU8 } = await import('fflate')
const { zipParts } = await import('ky/src/io/docx.js')
const { writeWordDocx } = await import('ky/src/word/wordmode.js')
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')
const wait = ms => new Promise(r => setTimeout(r, ms))

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
  NS = `xmlns:w="${W}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"`
const t = text => `<w:r><w:t xml:space="preserve">${text}</w:t></w:r>`,
  p = (inside, props = '') => `<w:p>${props && `<w:pPr>${props}</w:pPr>`}${inside}</w:p>`,
  sdt = (props, inside) =>
    `<w:sdt><w:sdtPr>${props}</w:sdtPr><w:sdtEndPr/><w:sdtContent>${inside}</w:sdtContent></w:sdt>`,
  cell = inside => `<w:tc><w:tcPr><w:tcW w:w="4000" w:type="dxa"/></w:tcPr>${inside}</w:tc>`
const tall = (merge, inside) => cell(inside).replace('</w:tcPr>', `<w:vMerge${merge}/></w:tcPr>`)
const BREAK = '<w:r><w:br w:type="page"/></w:r>',
  BOLD = '<w:rPr><w:b/><w:sz w:val="40"/></w:rPr>',
  TITLE = '<w:pStyle w:val="H1"/>',
  PAGE =
    '<w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="700" w:footer="700" w:gutter="0"/>'
const body = [
  sdt(
    '<w:id w:val="1"/><w:docPartObj><w:docPartGallery w:val="Table of Contents"/></w:docPartObj>',
    p(t('ענן'), TITLE) + sdt('<w:id w:val="2"/>', p(t('גשם'))) + p(t('רוח'))
  ),
  sdt(
    '<w:id w:val="3"/><w:showingPlcHdr/><w:dataBinding w:xpath="/a" w:storeItemID="{1}"/><w:text/>',
    p(t('שלג עמוק'))
  ),
  '<w:customXml w:element="x"><w:customXmlPr><w:attr w:name="n" w:val="v"/></w:customXmlPr>' +
    p(t('ברד')) +
    '</w:customXml>',
  p(BREAK, BOLD),
  '<w:tbl><w:tblPr><w:tblW w:w="8000" w:type="dxa"/></w:tblPr><w:tblGrid><w:gridCol w:w="4000"/><w:gridCol w:w="4000"/></w:tblGrid>' +
    `<w:tr><w:tblPrEx><w:tblCellMar><w:top w:w="0" w:type="dxa"/></w:tblCellMar></w:tblPrEx>${cell(p(t('נחל'), TITLE))}${cell(p(t('אבן')))}<w:bookmarkStart w:id="7" w:name="שורה"/></w:tr>` +
    `<w:bookmarkEnd w:id="7"/><w:tr>${cell(p(t('חול') + BREAK + t('סלע')))}${cell(p(BREAK, BOLD) + p(t('עץ')))}</w:tr>` +
    // תא שנמשך לשורה הבאה, ובתא ההמשך שלו מעבר עמוד וכותרת ריקה
    `<w:tr>${tall(' w:val="restart"', p(t('אגם')))}${cell(p(t('גל')))}</w:tr>` +
    `<w:tr><w:tblPrEx><w:jc w:val="center"/></w:tblPrEx>${tall('', p(BREAK, BOLD) + p('', TITLE))}${cell(p(t('חוף')))}</w:tr></w:tbl>`,
  p(t('עלה') + BREAK + t('פרח'), `<w:sectPr>${PAGE}</w:sectPr>`),
  p(t('שורש') + BREAK + t('ענף')),
  p(t('סוף'))
].join('')
const source = zipSync({
  '[Content_Types].xml': strToU8(
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>'
  ),
  '_rels/.rels': strToU8(
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'
  ),
  'word/_rels/document.xml.rels': strToU8(
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'
  ),
  'word/styles.xml': strToU8(
    `<w:styles ${NS}><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style><w:style w:type="paragraph" w:styleId="H1"><w:name w:val="heading 1"/><w:pPr><w:outlineLvl w:val="0"/></w:pPr></w:style></w:styles>`
  ),
  'word/document.xml': strToU8(`<w:document ${NS}><w:body>${body}<w:sectPr>${PAGE}</w:sectPr></w:body></w:document>`)
})
/** המבנה של הגוף: כל אלמנט עם המאפיינים שלו, לפי הסדר. הגבולות של הסימניות נבדקים לחוד */
const shape = async bytes => {
  const root = await zipParts(bytes.slice().buffer)('word/document.xml')
  const line = el =>
    /^bookmark/.test(el.localName)
      ? ''
      : el.localName === 't'
        ? el.textContent
        : `${el.localName}${[...el.attributes].map(a => (a.prefix === 'xmlns' || a.prefix === 'xml' ? '' : ` ${a.localName}=${a.value}`)).join('')}(${[...el.children].map(line).join('')})`
  return line(root.children[0])
}
const save = async () => (await writeWordDocx(app.view.state.doc, app.meta, app.tab.wordPkg)).bytes
/** בקצרה: מה עטוף במה, ומה הטקסט */
const brief = async bytes => {
  const root = await zipParts(bytes.slice().buffer)('word/document.xml')
  const walk = el => {
    const inside = () => [...el.children].map(walk).filter(Boolean).join(' '),
      has = name => el.children[0].getElementsByTagNameNS(W, name).length
    if (el.localName === 'sdt')
      return `{${has('showingPlcHdr') ? 'דוגמה ' : ''}${has('dataBinding') ? 'קשור ' : ''}${walk(el.lastElementChild)}}`
    if (el.localName === 'customXml') return `<${inside()}>`
    if (el.localName === 'tbl') return `טבלה(${inside()})`
    if (el.localName === 'p') return `[${inside()}]`
    return { t: el.textContent, br: '/', sectPr: '§' }[el.localName] ?? inside()
  }
  return walk(root.children[0])
}
const out = {}
const open = async (bytes, name) => {
  await F.openFile(new File([bytes], name))
  await wait(700)
}
// בית מיותר בסוף הקובץ: Word פותח, וקודם כאן לא
await open(Uint8Array.from([...source, 10]), 'שלם.docx')
const before = await shape(source),
  saved = await save()
const now = await shape(saved)
out.same = now === before || now.slice([...now].findIndex((c, i) => c !== before[i]) - 60).slice(0, 200)
const xml = new TextDecoder().decode(await zipParts(saved.slice().buffer)('word/document.xml', true))
out.marks = [xml.match(/<w:bookmarkStart/g)?.length, xml.match(/<w:bookmarkEnd/g)?.length]
out.brief = await brief(saved)
const find = word => {
  let at = -1
  app.view.state.doc.descendants((n, pos) => {
    if (n.isText && n.text.includes(word)) at = pos + n.text.indexOf(word)
  })
  return at
}
/** עריכה על המסמך המקורי, מה נשמר, וחזרה */
const first = app.view.state
const after = async edit => {
  const { tr } = app.view.state
  edit(tr)
  app.view.dispatch(tr)
  const text = await brief(await save())
  app.view.updateState(first)
  return text
}
const block = word => {
  const $at = first.doc.resolve(find(word))
  return [$at.before(1), $at.after(1)]
}
out.typed = await after(tr => tr.insertText('־קשת', find('גשם') + 3))
out.bound = await after(tr => tr.insertText(' קר', find('שלג עמוק') + 3))
out.split = await after(tr => tr.split(find('רוח') + 1))
out.splitBound = await after(tr => tr.split(find('שלג עמוק') + 3))
out.firstGone = await after(tr => tr.delete(...block('ענן')))
out.allGone = await after(tr => tr.delete(block('ענן')[0], block('רוח')[1]))
out.moved = await after(tr => {
  const [from, to] = block('סוף'),
    node = first.doc.nodeAt(from)
  tr.delete(from, to).insert(block('גשם')[1], node)
})
out.section = await after(tr => tr.insertText('־קשת', find('עלה') + 3))
// שורה שנוספה אחרי שורה עם חריגות ממראה הטבלה: כל שורה נכתבת עם החריגות של השורה שממנה באה
const { runCommand } = await import('ky/src/commands.js')
const { TextSelection } = await import('prosemirror-state')
app.view.dispatch(first.tr.setSelection(TextSelection.create(first.doc, find('חוף'))))
runCommand('table_row')
out.rowAdded = (await shape(await save())).match(/tr\((?:tblPrEx\((?:jc|tblCellMar))?/g).join(' ')
app.view.updateState(first)
for (const tab of app.tabs) tab.dirty = false
return out
