// תמונה בתוך שורה ובתא של טבלה: הוספה, מעבר בין שורה משלה לשורה עם הטקסט, גודל, חיתוך ליחס ולאליפסה,
// ביטול, שמירה, העתקה, כל מנועי העימוד, הדפסה, ייצוא, Word לשני הכיוונים, ותמונה שהגיעה ממסמך Word
const { app } = await import('ky/src/ctx.js')
const { userPrefs } = await import('ky/src/ctx/prefs.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const { commands, runCommand } = await import('ky/src/commands.js')
const { ImageView } = await import('ky/src/editor/imageview.js')
const { usedLook } = await import('ky/src/editor/picturefx.js')
const { layoutDocument } = await import('ky/src/layout/choose.js')
const { serializeTab, parseFile } = await import('ky/src/io/storage.js')
const { exportDOCX, exportHTML, exportText } = await import('ky/src/io/export.js')
const { readDocx, zipParts } = await import('ky/src/io/docx.js')
const { openWord } = await import('ky/src/io/fileops.js')
const { convertWord } = await import('ky/src/io/fileops/open.js')
const { writeWordDocx } = await import('ky/src/word/wordmode.js')
const { DOMSerializer, DOMParser: PMParser } = await import('prosemirror-model')
const { NodeSelection, TextSelection } = await import('prosemirror-state')
const { undo } = await import('prosemirror-history')
const { zipSync } = await import('fflate')
const w = ms => new Promise(r => setTimeout(r, ms))
const o = {}
const r1 = n => Math.round(n * 10) / 10
const c = document.createElement('canvas')
c.width = 600
c.height = 400
const g = c.getContext('2d')
g.fillStyle = '#2a6'
g.fillRect(0, 0, 600, 400)
const src = c.toDataURL('image/png')
const text = 'המחבר כותב במחברת קטע לדוגמה ובשוליים מצרף הערה קצרה המבהירה את סדר הדברים. '
const T = n => S.text(text.repeat(n))
const P = (...content) => S.nodes.paragraph.create({ id: newId() }, content)
const inPic = (a = {}) => S.nodes.inline_image.create({ src, natW: 600, natH: 400, w: 30, ...a })
const pic = (a = {}) => S.nodes.image.create({ id: newId(), src, natW: 600, natH: 400, width: 50, ...a })
const cell = (...content) => S.nodes.table_cell.create(null, P(...content))
const table = (...cells) => S.nodes.table.create(null, S.nodes.table_row.create(null, cells))
await app.file.newDoc('plain')
await w(500)
const view = () => app.view
const load = (...blocks) => view().dispatch(view().state.tr.replaceWith(0, view().state.doc.content.size, blocks))
// כל התמונות בחיבור: סוג, מקום, רוחב, ומה שונה מתמונה רגילה
const pictures = (doc = view().state.doc) => {
  const out = []
  doc.descendants((n, pos) => {
    const type = n.type.name
    if (type !== 'image' && type !== 'inline_image') return
    const $p = doc.resolve(pos),
      crop = ['cropT', 'cropR', 'cropB', 'cropL'].map(k => n.attrs[k])
    out.push([
      type === 'image' ? 'block ' + n.attrs.wrap : 'in ' + ($p.depth > 1 ? 'cell' : $p.parent.type.name),
      $p.parentOffset,
      r1(n.attrs.w ?? n.attrs.width),
      usedLook(n.attrs),
      crop.some(Boolean) ? crop : ''
    ])
  })
  return out
}
const first = () => {
  let at = null
  view().state.doc.descendants((n, pos) => {
    if (at == null && /image$/.test(n.type.name)) at = pos
    return at == null
  })
  return at
}
const pick = (at = first()) => view().dispatch(view().state.tr.setSelection(NodeSelection.create(view().state.doc, at)))
const cmd = async id => {
  runCommand(id)
  await w(80)
}

// ---- הוספה: בתא תמיד בתוך השורה, ובטקסט רק כשמבקשים ----
load(P(T(1)), table(cell(S.text('תא')), cell()), P(T(2)))
await w(200)
let empty = null
view().state.doc.descendants((n, pos) => {
  if (n.type.name === 'paragraph' && !n.content.size) empty = pos + 1
})
const room = view().domAtPos(empty).node
const caret = at => view().dispatch(view().state.tr.setSelection(TextSelection.create(view().state.doc, at)))
caret(empty)
ImageView.insertNodes(view(), [pic()])
await w(200)
const shown = () => view().dom.querySelector('.inpic').getBoundingClientRect()
o.inCell = {
  is: pictures().map(x => x[0]),
  fits: shown().width <= room.offsetWidth && shown().width > room.offsetWidth * 0.8,
  selected: view().state.selection.node?.type.name,
  blocks: view().state.doc.childCount
}
undo(view().state, view().dispatch)
o.undone = pictures().length
caret(10)
ImageView.insertNodes(view(), [pic()], null, true)
o.inText = pictures()
undo(view().state, view().dispatch)
// בחלון בחירת הקובץ של שתי הפקודות
const files = []
const click = HTMLInputElement.prototype.click
HTMLInputElement.prototype.click = function () {
  files.push(this)
}
const file = new File([await new Promise(done => c.toBlob(done, 'image/png'))], 'a.png', { type: 'image/png' })
const choose = async id => {
  runCommand(id)
  const list = new DataTransfer()
  list.items.add(file)
  const input = files.pop()
  Object.defineProperty(input, 'files', { value: list.files })
  input.onchange()
  await w(400)
}
caret(10)
await choose('image_here')
o.here = pictures().map(x => x.slice(0, 3))
undo(view().state, view().dispatch)
caret(10)
await choose('image')
o.usual = pictures().map(x => x.slice(0, 3))
HTMLInputElement.prototype.click = click

// ---- מעבר בין המקומות ----
load(P(T(1)), pic({ rot: 90, alt: 'תיאור' }), P(T(2)))
pick()
o.moves = []
for (const id of ['image_inline', 'image_wrap', 'image_inline', 'image_block', 'image_inline', 'image_anchor_top']) {
  await cmd(id)
  o.moves.push([id, ...pictures()[0].slice(0, 3)])
}
o.kept = pictures()[0][3]
o.text = view().state.doc.textContent === text.repeat(3)
for (let i = 0; i < 6; i++) undo(view().state, view().dispatch)
o.movesUndone = pictures()[0].slice(0, 3)
// הכיתוב עובר לפסקה משלו, ובתמונה יחידה בפסקה הפסקה הופכת לתמונה
load(pic({ caption: 'כיתוב לתמונה' }), P(T(1)))
pick()
await cmd('image_inline')
o.caption = [pictures()[0][0], view().state.doc.child(1).textContent, view().state.doc.childCount]
pick()
await cmd('image_block')
o.alone = [pictures()[0][0], view().state.doc.childCount]
// בתא אי אפשר לצאת מהשורה; היישור הוא של הפסקה
load(P(T(1)), table(cell(inPic()), cell(S.text('ב'))), P(T(1)))
pick()
await cmd('image_block')
await cmd('image_wrap')
await cmd('image_align_center')
o.cell = [pictures()[0][0], view().state.selection.$from.parent.attrs.align]
o.active = ['image_inline', 'image_block', 'image_wrap'].map(id => commands.get(id).active(view().state))

// מתמונה ממורכזת בשורה ל"עטיפה" בסרגל שעל התמונה: עוטפים מצד אחד, ולא במרכז
load(S.nodes.paragraph.create({ id: newId(), align: 'center' }, inPic()), P(T(2)))
pick()
;[...view().dom.querySelectorAll('.inpic .img-bar button')].find(b => b.textContent === 'עטיפה').click()
await w(80)
o.barWrap = [pictures()[0][0], view().state.selection.node.attrs.align]
// בדף שער אין שורה משלה לתמונה, וההודעה אומרת זאת
load(S.nodes.title_page.create(null, [P(S.text('שער')), P(inPic())]), P(T(1)))
pick()
document.querySelectorAll('.toast').forEach(t => t.remove())
await cmd('image_block')
o.titlePage = [pictures()[0][0], document.querySelector('.toast')?.textContent]
// בתא צר הגודל שנשמר הוא עד רוחב התא: גם בהחזרת הגודל המקורי וגם בהדבקה
load(pic(), table(cell(S.text('א'), inPic()), cell(), cell(), cell()), P(T(1)))
await w(100)
const inline = () => {
  const out = []
  view().state.doc.descendants((n, pos) => void (n.type.name === 'inline_image' && out.push(pos)))
  return out
}
pick(inline()[0])
await cmd('image_reset_size')
pick(first())
const wide = view().state.selection.content()
caret(inline()[0])
const { dom: wideDom } = view().serializeForClipboard(wide),
  wideData = new DataTransfer()
wideData.setData('text/html', wideDom.innerHTML)
view().dom.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: wideData }))
await w(100)
o.narrow = inline().map(pos => {
  const cellWidth = view().nodeDOM(pos).closest('td').offsetWidth / (96 / 25.4),
    width = view().state.doc.nodeAt(pos).attrs.w
  return width < cellWidth && width > cellWidth * 0.8
})

// ---- גודל, חיתוך ומראה ----
load(P(T(1), inPic(), T(1)))
pick()
const size = () => {
  const n = view().state.selection.node.attrs
  return [r1(n.w), ['cropT', 'cropR', 'cropB', 'cropL'].map(k => n[k]).join(' '), usedLook(n)]
}
const zoom = view().dom.getBoundingClientRect().width / view().dom.offsetWidth
const handle = view().dom.querySelector('.inpic .ih-w')
const mouse = (type, x) => new PointerEvent(type, { bubbles: true, clientX: x, clientY: 10 })
handle.dispatchEvent(mouse('pointerdown', 100))
window.dispatchEvent(mouse('pointermove', 100 - (96 / 25.4) * 10 * zoom))
window.dispatchEvent(mouse('pointerup', 0))
await w(100)
o.dragged = size()[0]
undo(view().state, view().dispatch)
pick()
o.crops = {}
for (const id of ['1_1', '3_2', '4_3', '16_9', '2_3', '3_4']) {
  await cmd('image_crop_' + id)
  const box = shown()
  o.crops[id] = [...size().slice(0, 2), Math.round((box.width / box.height) * 100) / 100]
}
await cmd('image_crop_1_1')
await cmd('image_crop_ellipse')
o.circle = [size(), getComputedStyle(view().dom.querySelector('.inpic .imgwin')).borderRadius]
o.cropActive = ['image_crop_1_1', 'image_crop_4_3', 'image_crop_ellipse'].map(id =>
  commands.get(id).active(view().state)
)
await cmd('image_reset_size')
o.reset = size()
// החלון: יחס קבוע שנשמר בזמן השינוי, אליפסה, רוחב בס״מ
const field = name =>
  [...document.querySelectorAll('.dlg .frm > *')].find(x => x.textContent === name)?.nextElementSibling
const set = (input, value) => {
  input.value = value
  input.dispatchEvent(new Event(input.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }))
}
await cmd('image_crop')
await w(300)
set(field('יחס קבוע').querySelector('select') || field('יחס קבוע'), '16:9')
const sides = [...document.querySelectorAll('.imgd-cropn input')]
set(sides[2], '30')
o.held = sides.map(i => +i.value)
set(field('חיתוך לצורה').querySelector('select') || field('חיתוך לצורה'), 'ellipse')
set(field('רוחב').querySelector('input'), '5')
o.preview = !!document.querySelector('.imgd-prev p .inpic')
document.querySelector('.dlg-foot .btn.pri').click()
await w(200)
o.dialog = size()

// ---- בכל מנוע אותן מידות, והתמונה בתוך השורה ----
const LOOKS = [
  {},
  { w: 20, cropL: 16.67, cropR: 16.66, cut: 'ellipse', line: 'solid', lineW: 2, lineC: '#aa2222' },
  { w: 25, shadow: 'br' },
  { w: 20, rot: 90, flipH: true, alt: 'תיאור "קצר"', tone: 'gray' }
]
const doc = () => [
  P(T(1), ...LOOKS.flatMap(a => [inPic(a), T(1)])),
  P(inPic({ w: 12 })),
  table(cell(inPic({ w: 25 })), cell(S.text('טקסט '), inPic({ w: 20, round: 20 })), cell(inPic({ w: 160 }))),
  P(T(1))
]
load(...doc())
await w(400)
const PX = 96 / 25.4
const boxes = (root, k = 1) =>
  [...root.querySelectorAll('.inpic')].map(e => {
    const b = e.getBoundingClientRect()
    return r1(b.width / PX / k) + '×' + r1(b.height / PX / k)
  })
o.editor = boxes(view().dom, zoom)
const alike = (a, b) =>
  a.length === b.length && a.every((x, i) => x.split('×').every((n, k) => Math.abs(n - b[i].split('×')[k]) <= 0.2))
const host = document.createElement('div')
host.style.cssText = 'position:absolute;left:-30000px;top:0'
const stage = host.cloneNode()
stage.style.left = '0'
stage.style.zIndex = '-5'
document.body.append(host, stage)
o.engines = {}
for (const [name, engine, body] of [
  ['lines', 'lines', {}],
  ['book', 'book', {}],
  ['classic', 'book', { engine: 'classic' }]
]) {
  const meta = JSON.parse(JSON.stringify(app.meta))
  if (name !== 'lines') meta.settings.printLayout = false
  Object.assign(meta.layout.body, body)
  const was = userPrefs.prefs.layoutEngine
  userPrefs.prefs.layoutEngine = engine
  try {
    const r = await layoutDocument(view().state.doc, meta, host, stage)
    const same = alike(boxes(stage), o.editor) || boxes(stage)
    // התמונה באותה שורה עם טקסט, והטקסט כולו מודפס
    const all = stage.textContent.replace(/\s+/g, '')
    o.engines[name] = [r.engine || engine, r.fallback || '', same, all.split('המחברכותב').length - 1]
  } catch (e) {
    o.engines[name] = String(e.message)
  }
  userPrefs.prefs.layoutEngine = was
}
stage.replaceChildren()
// הבדיקה לפני הדפסה: תמונה חתוכה נמדדת לפי החלק שרואים, ולא לפי כל התמונה
{
  const { services } = await import('ky/src/ctx/services.js')
  const { collect } = await import('ky/src/ui/pages/preflight.js')
  const meta = JSON.parse(JSON.stringify(app.meta)),
    prefs = userPrefs.prefs,
    engine = prefs.layoutEngine,
    { pv } = services
  meta.settings.printLayout = false
  prefs.layoutEngine = 'book'
  const cut = S.nodes.doc.create(null, [P(T(1), inPic({ w: 50, cropL: 40, cropR: 40 })), P(T(1))])
  await layoutDocument(cut, meta, host, stage)
  services.pv = { state: { result: { issues: [], els: [...stage.children] } } }
  o.preflight = [
    [...stage.querySelectorAll('.flow-frame .inpic')].length,
    (await collect({ book: true })).filter(i => /רחבה משטח/.test(i.msg)).length
  ]
  services.pv = pv
  prefs.layoutEngine = engine
  stage.replaceChildren()
}
// ההדפסה של עמודי הכתיבה
const { sheetContext, buildSheets } = await import('ky/src/ui/pages/printsheet.js')
buildSheets(sheetContext(app.pageWrite), [0], stage)
o.printed = [
  alike(boxes(stage), o.editor) || boxes(stage),
  [...stage.querySelectorAll('.ih, .img-bar')].every(e => getComputedStyle(e).visibility === 'hidden')
]
stage.remove()

// ---- שמירה, העתקה וייצוא ----
const was = JSON.stringify(pictures())
const saved = parseFile(JSON.stringify(serializeTab(app.tab)))
o.saved = [JSON.stringify(pictures(saved.doc)) === was, saved.copyOnly]
o.slim = Object.keys(serializeTab(app.tab).doc.content[1].content[0].attrs).join()
const holder = document.createElement('div')
holder.append(DOMSerializer.fromSchema(S).serializeFragment(view().state.doc.content))
o.copied = JSON.stringify(pictures(PMParser.fromSchema(S).parse(holder))) === was
// הדבקה אמיתית: תמונה מהשורה, ותמונה בשורה משלה אל תוך תא
const paste = slice => {
  const { dom, text: plain } = view().serializeForClipboard(slice),
    data = new DataTransfer()
  data.setData('text/html', dom.innerHTML)
  data.setData('text/plain', plain)
  view().dom.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: data }))
}
pick()
const one = view().state.selection.content()
caret(5)
paste(one)
o.pasted = pictures()[0].slice(0, 3)
load(pic(), table(cell(S.text('כאן')), cell()), P(T(1)))
pick()
const block = view().state.selection.content()
caret(first() + 5)
paste(block)
o.pastedInCell = [pictures().map(x => x[0]), view().state.doc.childCount]
load(...doc())
const html = exportHTML(view().state.doc, app.meta)
const page = new DOMParser().parseFromString(html, 'text/html')
o.html = [page.querySelectorAll('p .inpic img').length, page.querySelectorAll('td p .inpic').length, page.querySelectorAll('p').length] // prettier-ignore
o.plain = exportText(view().state.doc, app.meta).split('[תמונה').length - 1

// ---- Word ----
const xmlOf = async bytes => new TextDecoder().decode(await zipParts(bytes.buffer.slice(0))('word/document.xml', true))
const bytesOf = async () => new Uint8Array(await exportDOCX(view().state.doc, app.meta).blob.arrayBuffer())
const good = xml => !new DOMParser().parseFromString(xml, 'application/xml').querySelector('parsererror')
const bytes = await bytesOf(),
  xml = await xmlOf(bytes)
o.xml = [
  good(xml),
  xml.split('<wp:inline').length - 1,
  [...xml.matchAll(/prst="[a-z]+"|<a:outerShdw [^>]*>|<a:srcRect[^>]*>|descr="[^"]*"/gi)].map(m => m[0])
]
const back = await readDocx(bytes.buffer.slice(0))
o.word = JSON.stringify(pictures(back.doc)) === was || pictures(back.doc)
o.wordWarnings = back.warnings
// תמונה רגילה באליפסה
load(P(T(1)), pic({ cut: 'ellipse' }), P(T(1)))
o.blockWord = pictures((await readDocx((await bytesOf()).buffer.slice(0))).doc)

// ---- מסמך Word: התמונות נשמרות כמו שהן, ואפשר לערוך אותן ולהוסיף חדשות ----
load(...doc())
const read = zipParts((await bytesOf()).buffer.slice(0)),
  parts = {}
for (const name of read.names()) if (!/customXml|\/$/.test(name)) parts[name] = await read(name, true)
const dec = new TextDecoder(),
  enc = new TextEncoder()
for (const name of ['[Content_Types].xml', 'word/_rels/document.xml.rels'])
  parts[name] = enc.encode(dec.decode(parts[name]).replace(/<(Override|Relationship) [^>]*customXml[^>]*>/g, ''))
await openWord(new File([zipSync(parts)], 'pictures.docx'))
await w(700)
const kinds = () => {
  const out = {}
  view().state.doc.descendants(n => {
    if (/image|object/.test(n.type.name)) out[n.type.name] = (out[n.type.name] || 0) + 1
  })
  return out
}
const store = async () => {
  const { bytes: b, report } = await writeWordDocx(view().state.doc, app.meta, app.tab.wordPkg),
    x = await xmlOf(b)
  return { x, bytes: b, list: [good(x), x.split('<wp:inline').length - 1, report.rewritten, report.images] }
}
o.native = { mode: !!app.meta.word, kinds: kinds(), stored: (await store()).list }
const objects = []
view().state.doc.descendants((n, pos) => {
  if (n.type.name === 'word_object') objects.push(pos)
})
// יישור הפסקה וכיתוב אינם שינוי בתמונה: היא נשארת כמו במקור
pick(objects[1])
await cmd('image_align_center')
o.nativeAlign = [view().state.selection.$from.parent.attrs.align, kinds()]
undo(view().state, view().dispatch)
// שינוי של תמונה מהקובץ: האליפסה האדומה מקבלת צל וגדלה
pick(objects[1])
await cmd('image_look_shadow')
o.nativeEdit = [size(), kinds()]
undo(view().state, view().dispatch)
o.nativeUndo = kinds()
view()
  .dom.querySelectorAll('.wo-image img')[1]
  .dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true }))
await w(500)
o.nativeDialog = document.querySelector('.dlg-head, .dlg h2, .dlg h3')?.textContent.replace(/[✕×]/g, '').trim()
document.querySelector('.dlg-foot .btn:last-child').click()
await w(200)
pick(objects[1])
await cmd('image_rotate_right')
caret(8)
ImageView.insertNodes(view(), [pic()], null, true)
const edited = await store()
o.nativeSaved = edited.list
const again = await readDocx(edited.bytes.buffer.slice(0))
o.nativeBack = pictures(again.doc).map(x => [x[0], x[2], x[3]?.rot || 0])
const written = d => {
  let all = ''
  d.descendants(n => void (all += n.text || ''))
  return all
}
o.nativeText = written(again.doc) === written(view().state.doc)
// המרה לחיבור רושם: התמונות נשארות בשורה ובתא
await convertWord()
await w(900)
o.converted = [!!app.meta.word, kinds(), pictures().map(x => [x[0], x[2]])]
document.querySelectorAll('.toast').forEach(t => t.remove())
return o
