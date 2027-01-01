// ציור שרושם לא מציג (תרשים, צורה, אובייקט של תוכנה אחרת): בכתיבה ציון שאומר מה הוא, ובעמודים ובהדפסה מקום
// ריק. הציור נשאר בקובץ גם אחרי עריכה לידו. קודם היה במקומו טקסט, "[תמונה או אובייקט]", והוא הודפס
const { zipSync, strToU8 } = await import('fflate')
const { zipParts } = await import('ky/src/io/docx.js')
const { writeWordDocx } = await import('ky/src/word/wordmode.js')
const { app } = await import('ky/src/ctx.js')
const { LayoutCopy, unseenIn } = await import('ky/src/word/wordlayout/copy.js')
const { blanksIn, hideMarks } = await import('ky/src/doc/objectmark.js')
const { standardPrint } = await import('ky/src/ui/pages/standardprint.js')
const { printSelection } = await import('ky/src/ui/pages/printselection.js')
const { TextSelection } = await import('prosemirror-state')
const F = await import('ky/src/io/fileops.js')
const wait = ms => new Promise(r => setTimeout(r, ms))

const NS =
  'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office"'
const graphic = (uri, n, floats) => {
  const size = '<wp:extent cx="1800000" cy="720000"/>',
    data = `<wp:docPr id="${n}" name="D${n}"/><a:graphic><a:graphicData uri="${uri}"/></a:graphic>`
  return floats
    ? `<w:drawing><wp:anchor behindDoc="1">${size}<wp:wrapNone/>${data}</wp:anchor></w:drawing>`
    : `<w:drawing><wp:inline>${size}${data}</wp:inline></w:drawing>`
}
const CHART = 'http://schemas.openxmlformats.org/drawingml/2006/chart',
  SHAPE = 'http://schemas.microsoft.com/office/word/2010/wordprocessingShape'
const t = text => `<w:r><w:t xml:space="preserve">${text}</w:t></w:r>`,
  r = inside => `<w:r>${inside}</w:r>`,
  p = (...runs) => `<w:p>${runs.join('')}</w:p>`
const rel = (id, type, target) =>
  `<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${type}" Target="${target}"/>`
const RELS = '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
  MAIN = 'application/vnd.openxmlformats-officedocument.wordprocessingml.',
  PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
// תרשים מהסוג החדש: Word שומר לצידו תמונה
const withPicture = `<mc:AlternateContent><mc:Choice Requires="cx1">${graphic('http://schemas.microsoft.com/office/drawing/2014/chartex', 6)}</mc:Choice><mc:Fallback><w:pict><v:shape style="width:60pt;height:40pt"><v:imagedata r:id="rId2"/></v:shape></w:pict></mc:Fallback></mc:AlternateContent>`
const source = zipSync({
  '[Content_Types].xml': strToU8(
    `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="${MAIN}document.main+xml"/><Override PartName="/word/styles.xml" ContentType="${MAIN}styles+xml"/><Override PartName="/word/footnotes.xml" ContentType="${MAIN}footnotes+xml"/></Types>`
  ),
  '_rels/.rels': strToU8(`${RELS}${rel('rId1', 'officeDocument', 'word/document.xml')}</Relationships>`),
  'word/_rels/document.xml.rels': strToU8(
    `${RELS}${rel('rId1', 'styles', 'styles.xml')}${rel('rId2', 'image', 'media/a.png')}${rel('rId3', 'footnotes', 'footnotes.xml')}</Relationships>`
  ),
  'word/media/a.png': Uint8Array.from(atob(PNG), c => c.charCodeAt(0)),
  'word/styles.xml': strToU8(
    `<w:styles ${NS}><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style></w:styles>`
  ),
  'word/footnotes.xml': strToU8(
    `<w:footnotes ${NS}><w:footnote w:id="1">${p(t('טל '), r(graphic(CHART, 9)), t(' שלג'))}</w:footnote></w:footnotes>`
  ),
  'word/document.xml': strToU8(
    `<w:document ${NS}><w:body>${p(r(graphic(CHART, 1)))}${p(t('ענן '), r(graphic(SHAPE, 2, true)), t(' גשם'), r('<w:footnoteReference w:id="1"/>'))}${p(t('רוח '), r('<w:object><v:shape style="width:60pt;height:40pt"/><o:OLEObject Type="Embed" ProgID="X"/></w:object>'), t(' ברד'))}${p(r(withPicture))}${p(t('סוף'))}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr></w:body></w:document>`
  )
})
const xmlOf = async bytes => {
  const read = zipParts(bytes.slice().buffer)
  return (
    new TextDecoder().decode(await read('word/document.xml', true)) +
    new TextDecoder().decode(await read('word/footnotes.xml', true))
  )
}
const out = {}
await F.openFile(new File([source], 'ציורים.docx'))
await wait(1000)
const view = app.view
// בכתיבה
out.marks = [...view.dom.querySelectorAll('.wo-lost')].map(e => [
  e.textContent,
  e.style.width ? 'בגודל הציור' : 'לפי הטקסט',
  getComputedStyle(e).visibility
])
// בהערה הציון הוא טקסט, כי התוכן שלה נשמר כטקסט
view.state.doc.descendants(n => {
  if (n.type.name === 'note') out.note = n.textContent
})
out.pictures = view.dom.querySelectorAll('.wo-image img').length
out.warnings = app.meta.word.warnings
// מה שנראה בעין: בלי מה שמוסתר
const seen = root => {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  let text = ''
  for (let n = walker.nextNode(); n; n = walker.nextNode())
    if (getComputedStyle(n.parentElement).visibility !== 'hidden') text += n.nodeValue
  return text
    .replace(/[\u2060\u2063]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}
const MARKS = /\[|תמונה|תרשים|צורה|אובייקט|יודפס/
// דפי הכתיבה
const host = document.createElement('div')
document.body.append(host)
await standardPrint({ into: host })
const all = text => ['ענן', 'גשם', 'טל', 'שלג', 'רוח', 'ברד', 'סוף'].filter(word => !text.includes(word))
out.sheets = [MARKS.test(seen(host)), all(seen(host))]
host.remove()
// תצוגת העימוד, וההדפסה לפי תבנית: אותו עותק
const copy = await new LayoutCopy().make({
  doc: view.state.doc,
  meta: app.meta,
  wordPkg: app.tab.wordPkg,
  template: 'mb'
})
const text = copy.doc.textContent
out.copy = [MARKS.test(text), blanksIn(text), unseenIn(view.state.doc).filter(x => x.kind === 'drawings').length]
// הציון באורך שלו, ולכן לחיצה בעמוד מגיעה למקום הנכון במסמך
out.lengths = copy.doc.children.map((n, i) => {
  let size = 0
  view.state.doc.child(i).forEach(c => (size += c.attrs.lost ? c.attrs.label.length : c.nodeSize))
  return n.content.size === size
})
// הדפסת הטקסט המסומן
let selected = ''
window.print = () => {
  selected = seen(document.querySelector('.print-selection'))
  window.dispatchEvent(new Event('afterprint'))
}
view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 1, view.state.doc.content.size - 1)))
const printing = printSelection()
for (let i = 0; i < 100 && !document.querySelector('.dlg .pri'); i++) await wait(30)
out.question = document.querySelector('.dlg .dlg-body').textContent
;[...document.querySelectorAll('.dlg .btn')].find(b => b.textContent === 'להדפיס בכל זאת').click()
await printing
await wait(300)
out.selection = [MARKS.test(selected), all(selected)]
// ציון כטקסט שנחתך בין שורות ובין עיצובים
const broken = document.createElement('p')
broken.innerHTML = 'א [תמונה <b>או אובי</b><i>יקט] ב [תרשים מ־W</i>ord] ג'
document.body.append(broken)
hideMarks(broken)
out.broken = [seen(broken), broken.textContent]
broken.remove()
// השמירה: בלי עריכה, ואחרי עריכה ליד כל ציור
const kept = xml => ({
  same: [/graphicData/g, /OLEObject/g, /AlternateContent>/g].map(x => xml.match(x)?.length),
  written: /\[|יודפס/.test(xml),
  text: [...xml.matchAll(/<w:t[^>]*>([^<]*)/g)].map(m => m[1]).join('|')
})
const save = async () => kept(await xmlOf((await writeWordDocx(view.state.doc, app.meta, app.tab.wordPkg)).bytes))
out.before = kept(await xmlOf(source))
out.unedited = await save()
for (const word of ['ענן', 'גשם', 'ברד', 'שלג']) {
  let at = -1
  view.state.doc.descendants((n, pos) => {
    if (n.isText && n.text.includes(word)) at = pos + n.text.indexOf(word) + word.length
  })
  view.dispatch(view.state.tr.insertText('־קשת', at))
}
out.edited = await save()
// טיוטה מגרסה קודמת: בהערה כתוב עוד הציון הישן, והתרשים נשמר
{
  const { doc, tr } = view.state
  doc.descendants((n, pos) => {
    const at = n.isText ? n.text.indexOf('[תרשים מ־Word]') : -1
    if (at >= 0) tr.insertText('[תמונה או אובייקט]', pos + at, pos + at + '[תרשים מ־Word]'.length)
  })
  view.dispatch(tr)
  const pkg = app.tab.wordPkg
  pkg.notes = JSON.parse(JSON.stringify(pkg.notes).replaceAll('[תרשים מ־Word]', '[תמונה או אובייקט]'))
}
out.draft = JSON.stringify(await save()) === JSON.stringify(out.edited)
for (const tab of app.tabs) tab.dirty = false
return out
