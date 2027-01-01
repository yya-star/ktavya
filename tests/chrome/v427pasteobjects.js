// צורה, תרשים, תיבת טקסט ואובייקט של תוכנה אחרת עוברים עם הטקסט בגזירה, בהעתקה ובהדבקה: באותו מסמך Word, ובין מסמכים
// עם החלקים שלהם. קודם הם אבדו, ובקובץ נכתב במקומם הציון כטקסט. מה שאי אפשר להעביר – בהודעה, ובלי ציון בקובץ
const { zipSync, strToU8 } = await import('fflate')
const { zipParts } = await import('ky/src/io/docx.js')
const { writeWordDocx } = await import('ky/src/word/wordmode.js')
const { dispatchPaste } = await import('ky/src/editor/clipread.js')
const { services } = await import('ky/src/ctx/services.js')
const { app } = await import('ky/src/ctx.js')
const { TextSelection } = await import('prosemirror-state')
const F = await import('ky/src/io/fileops.js')
const wait = ms => new Promise(r => setTimeout(r, ms))

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
  R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
  C = 'http://schemas.openxmlformats.org/drawingml/2006/chart',
  WPS = 'http://schemas.microsoft.com/office/word/2010/wordprocessingShape'
const PLAIN = `xmlns:w="${W}" xmlns:r="${R}"`,
  NS = `${PLAIN} xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:wps="${WPS}" xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml" mc:Ignorable="w14"`
const drawing = (uri, n, inside) =>
  `<w:drawing><wp:inline w14:anchorId="0000000${n}"><wp:extent cx="1800000" cy="720000"/><wp:docPr id="${n}" name="D${n}"/><a:graphic><a:graphicData uri="${uri}">${inside}</a:graphicData></a:graphic></wp:inline></w:drawing>`
const t = text => `<w:r><w:t xml:space="preserve">${text}</w:t></w:r>`,
  r = inside => `<w:r>${inside}</w:r>`,
  p = (...runs) => `<w:p>${runs.join('')}</w:p>`
const box = (n, style, inside) =>
  `<mc:AlternateContent><mc:Choice Requires="wps">${drawing(WPS, n, `<wps:wsp><wps:spPr/><wps:txbx><w:txbxContent><w:p><w:pPr><w:pStyle w:val="${style}"/></w:pPr>${inside}</w:p></w:txbxContent></wps:txbx><wps:bodyPr/></wps:wsp>`)}</mc:Choice></mc:AlternateContent>`
const chart = drawing(C, 1, `<c:chart xmlns:c="${C}" r:id="rId5"/>`)
const shape = `<mc:AlternateContent><mc:Choice Requires="wps">${drawing(WPS, 2, '<wps:wsp><wps:spPr/><wps:bodyPr/></wps:wsp>')}</mc:Choice></mc:AlternateContent>`
const ole =
  '<w:object><v:shape id="_x0000_i1025" style="width:60pt;height:40pt"/><o:OLEObject Type="Embed" ProgID="X" ShapeID="_x0000_i1025" ObjectID="_1" r:id="rId6"/></w:object>'
const rel = (id, type, target) => `<Relationship Id="${id}" Type="${R}/${type}" Target="${target}"/>`
const RELS = '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
  MAIN = 'application/vnd.openxmlformats-officedocument.'
const over = (name, type) => `<Override PartName="/word/${name}" ContentType="${MAIN}${type}+xml"/>`
const style = (id, name) => `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/></w:style>`
const docx = ({ ns, body, styles, rels = '', types = '', parts = {} }) =>
  zipSync({
    '[Content_Types].xml': strToU8(
      `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${over('document.xml', 'wordprocessingml.document.main')}${over('styles.xml', 'wordprocessingml.styles')}${types}</Types>`
    ),
    '_rels/.rels': strToU8(`${RELS}${rel('rId1', 'officeDocument', 'word/document.xml')}</Relationships>`),
    'word/_rels/document.xml.rels': strToU8(`${RELS}${rel('rId1', 'styles', 'styles.xml')}${rels}</Relationships>`),
    'word/styles.xml': strToU8(`<w:styles ${PLAIN}>${style('Normal', 'Normal')}${styles}</w:styles>`),
    'word/document.xml': strToU8(
      `<w:document ${ns}><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr></w:body></w:document>`
    ),
    ...parts
  })
const source = docx({
  ns: NS,
  styles: style('a7', 'תיבה') + style('a8', 'Only Here'),
  rels:
    rel('rId3', 'footnotes', 'footnotes.xml') +
    rel('rId5', 'chart', 'charts/chart1.xml') +
    rel('rId6', 'oleObject', 'embeddings/oleObject1.bin'),
  types:
    '<Default Extension="bin" ContentType="application/octet-stream"/>' +
    over('charts/chart1.xml', 'drawingml.chart') +
    over('footnotes.xml', 'wordprocessingml.footnotes'),
  parts: {
    'word/footnotes.xml': strToU8(`<w:footnotes ${NS}><w:footnote w:id="1">${p(t('טל'))}</w:footnote></w:footnotes>`),
    'word/charts/chart1.xml': strToU8(`<c:chartSpace xmlns:c="${C}"/>`),
    'word/charts/_rels/chart1.xml.rels': strToU8(
      `${RELS}${rel('rId1', 'package', '../embeddings/data1.bin')}</Relationships>`
    ),
    'word/embeddings/data1.bin': strToU8('נתונים'),
    'word/embeddings/oleObject1.bin': strToU8('אובייקט')
  },
  body: [
    p(t('ענן '), r(shape), t(' גשם')),
    p(t('רוח '), r(chart), t(' ברד')),
    p(t('שלג '), r(box(3, 'a7', t('אבן') + '<w:r><w:tab/></w:r>')), t(' חול')),
    p(t('עץ '), r(ole), t(' עלה')),
    p(t('נחל '), r(box(4, 'a8', r('<w:footnoteReference w:id="1"/>') + t('סלע'))), t(' ים')),
    p(t('סוף'))
  ].join('')
})
const other = docx({ ns: PLAIN, styles: style('b1', 'תיבה') + style('a7', 'אחר'), body: p(t('יעד')) + p(t('סיום')) })

const view = () => app.view
const words = (a, b) => {
  const { doc } = view().state
  let from = -1,
    to = -1
  doc.descendants((n, pos) => {
    if (!n.isText) return
    if (from < 0 && n.text.includes(a)) from = pos + n.text.indexOf(a)
    if (from >= 0 && to < 0 && n.text.includes(b)) to = pos + n.text.indexOf(b) + b.length
  })
  return [from, to]
}
const select = (from, to = from) => {
  const { state } = view()
  view().dispatch(state.tr.setSelection(TextSelection.create(state.doc, from, to)))
}
// כמו Ctrl+C ו־Ctrl+X: האירוע עובר בעורך, והלוח הוא מה שהוא כתב
const copy = (a, b, type = 'copy') => {
  select(...words(a, b))
  const clipboardData = new DataTransfer()
  view().dom.dispatchEvent(new ClipboardEvent(type, { clipboardData, bubbles: true, cancelable: true }))
  return { html: clipboardData.getData('text/html'), text: clipboardData.getData('text/plain') }
}
const pasteAfter = (word, clip) => {
  select(words(word, word)[1])
  dispatchPaste(view(), clip)
}
const count = (xml, x) => xml.split(x).length - 1
/** מה שנכתב, והאם הקובץ שלם: כל הפניה מגיעה לחלק שקיים, יש לו סוג, ואין מזהה כפול */
const save = async () => {
  const { bytes } = await writeWordDocx(view().state.doc, app.meta, app.tab.wordPkg),
    zip = zipParts(bytes.slice().buffer),
    files = {}
  for (const name of zip.names()) files[name] = (await zip(name, true)) || true
  const strFromU8 = x => new TextDecoder().decode(x),
    read = name => new DOMParser().parseFromString(strFromU8(files[name]), 'application/xml'),
    xml = strFromU8(files['word/document.xml']),
    main = read('word/document.xml'),
    wrong = []
  if (main.getElementsByTagName('parsererror').length) wrong.push('xml')
  const types = [...read('[Content_Types].xml').documentElement.children],
    names = types.map(x => x.getAttribute('PartName')).filter(Boolean)
  if (new Set(names).size < names.length) wrong.push('types')
  for (const name of Object.keys(files)) {
    if (name.endsWith('/') || name === '[Content_Types].xml') continue
    if (!types.some(x => x.getAttribute('PartName') === '/' + name || name.endsWith('.' + x.getAttribute('Extension'))))
      wrong.push('type ' + name)
    if (!name.endsWith('.rels')) continue
    const base = new URL('http://x/' + name.replace('_rels/', ''))
    for (const x of read(name).documentElement.children)
      if (!files[new URL(x.getAttribute('Target'), base).pathname.slice(1)])
        wrong.push('part ' + x.getAttribute('Target'))
  }
  const ids = [...read('word/_rels/document.xml.rels').documentElement.children].map(x => x.getAttribute('Id'))
  if (new Set(ids).size < ids.length) wrong.push('rels')
  const all = [...main.getElementsByTagName('*')],
    links = all.flatMap(el => [...el.attributes].filter(a => a.namespaceURI === R).map(a => a.value))
  for (const id of links) if (!ids.includes(id)) wrong.push('link ' + id)
  for (const el of all)
    for (const prefix of (el.getAttribute('Requires') || '').split(' ').filter(Boolean))
      if (!el.lookupNamespaceURI(prefix)) wrong.push('prefix ' + prefix)
  const unique = (list, what) => new Set(list).size < list.length && wrong.push('twice ' + what)
  unique(
    all.filter(el => el.localName === 'docPr').map(el => el.getAttribute('id')),
    'docPr'
  )
  unique(
    all.filter(el => el.nodeName === 'v:shape').map(el => el.getAttribute('id')),
    'shape'
  )
  unique(
    all.flatMap(el => el.getAttribute('w14:anchorId') || []),
    'anchorId'
  )
  unique(links, 'link')
  for (const el of all)
    if (el.localName === 'OLEObject' && !all.some(x => x.getAttribute('id') === el.getAttribute('ShapeID')))
      wrong.push('ole')
  return {
    drawings: count(xml, '<w:drawing'),
    charts: Object.keys(files).filter(x => /charts\/[^/]+$|embeddings\//.test(x)).length,
    ole: count(xml, '<o:OLEObject'),
    notes: count(xml, '<w:footnoteReference'),
    styles: [...xml.matchAll(/<w:pStyle w:val="([^"]+)"/g)].map(m => m[1]).join(),
    mark: /\[/.test(xml),
    text: [...main.getElementsByTagNameNS(W, 't')].map(x => x.textContent).join(''),
    wrong
  }
}
const out = {},
  said = [],
  { toast } = services
services.toast = (text, ...rest) => {
  if (/הודבק/.test(text)) said.push(text)
  return toast(text, ...rest)
}
const open = async (bytes, name) => {
  await F.openFile(new File([bytes], name))
  await wait(900)
  return app.tab
}
const first = await open(source, 'מקור.docx')
out.before = await save()
// גזירה והדבקה באותו מסמך
const cut = copy('ענן', 'ברד', 'cut')
out.clipText = cut.text
pasteAfter('סוף', cut)
out.cut = await save()
// עותק שני של הכול, גם של תיבה שיש בה הערה
pasteAfter('סוף', copy('שלג', 'ברד'))
out.copied = await save()
out.saidSame = said.splice(0)
// למסמך אחר, שאין בו אף אחת מהקידומות, ופעמיים
const clip = copy('שלג', 'עלה')
await open(other, 'יעד.docx')
pasteAfter('יעד', clip)
out.moved = await save()
pasteAfter('סיום', clip)
out.movedTwice = await save()
out.saidMoved = said.splice(0)
// מהמסמך השני לשלישי
const again = copy('שלג', 'עלה')
await open(other, 'שלישי.docx')
pasteAfter('יעד', again)
out.third = await save()
// תיבה עם הערה לא עוברת: הטקסט שלה כן. אחרי שינוי של הלוח – גם ציור לא
F.switchTab(first)
await wait(300)
out.back = app.tab === first
const bound = copy('נחל', 'ים'),
  lost = copy('ענן', 'גשם')
await open(other, 'רביעי.docx')
pasteAfter('יעד', bound)
pasteAfter('סיום', { ...lost, html: lost.html.replaceAll('&quot;key&quot;:&quot;', '&quot;key&quot;:&quot;x') })
out.left = await save()
out.saidLeft = said.splice(0)
services.toast = toast
for (const tab of app.tabs) tab.dirty = false
return out
