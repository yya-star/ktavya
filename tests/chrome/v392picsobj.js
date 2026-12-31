// צורות, תיבת טקסט, כתב מעוצב ותרשים: הוספה מהגלריה ומהחלון, עריכה בלחיצה כפולה, שינוי גודל בלי לעוות,
// שמירה ופתיחה, הדפסה בעמודים, וייצוא ל־Word (PNG) עם חזרה לעריכה
const { app } = await import('ky/src/ctx.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const { runCommand } = await import('ky/src/commands.js')
const { ImageView } = await import('ky/src/editor/imageview.js')
const { layoutDocument } = await import('ky/src/layout/choose.js')
const { serializeTab, parseFile } = await import('ky/src/io/storage.js')
const { exportDOCX, exportText } = await import('ky/src/io/export.js')
const { prepareImages } = await import('ky/src/io/export/pictureraster.js')
const { readDocx, zipParts } = await import('ky/src/io/docx.js')
const { cleanObject, newObject } = await import('ky/src/objects/model.js')
const { renderObject } = await import('ky/src/objects/render.js')
const { SHAPES, SHAPE_ORDER } = await import('ky/src/objects/geometry.js')
const { visualOrder } = await import('ky/src/objects/drawart.js')
const { ticks, slices } = await import('ky/src/objects/drawchart.js')
const { wrapLines } = await import('ky/src/objects/typeset.js')
const { TextSelection } = await import('prosemirror-state')
const { undo } = await import('prosemirror-history')
const w = ms => new Promise(r => setTimeout(r, ms))
const o = {}
const until = async (f, n = 60) => {
  for (let i = 0; i < n; i++) {
    const x = f()
    if (x) return x
    await w(50)
  }
  return null
}
const svgOf = src => new TextDecoder().decode(Uint8Array.from(atob(src.split(',')[1]), c => c.charCodeAt(0)))

// ---- הציור לבדו ----
o.shapes = SHAPE_ORDER.flatMap(([, ids]) => ids).length + '/' + Object.keys(SHAPES).length
o.bad = []
for (const type of Object.keys(SHAPES)) {
  const made = await renderObject(newObject('shape', { type, text: 'א<b>&' }))
  const xml = new DOMParser().parseFromString(svgOf(made.src), 'application/xml')
  if (xml.querySelector('parsererror') || /NaN|undefined/.test(svgOf(made.src))) o.bad.push(type)
  // כל הנקודות של הצורה בתוך הציור
  const svg = document.importNode(xml.documentElement, true)
  document.body.append(svg)
  const box = svg.querySelector('g').getBBox()
  svg.remove()
  if (box.x < -0.5 || box.y < -0.5 || box.x + box.width > made.natW + 0.5 || box.y + box.height > made.natH + 0.5)
    o.bad.push(type + ' ' + [box.x, box.y, box.width, box.height].map(Math.round))
}
// קלט לא תקין לא עובר לציור
const evil = cleanObject({
  kind: 'shape',
  type: '__proto__',
  fill: 'red" onload="x',
  font: 'A"/><script>',
  w: 'NaN',
  sw: 1e9,
  text: '<script>'
})
o.evil = [evil.type, evil.fill, evil.font, evil.w, evil.sw, /<script/.test(svgOf((await renderObject(evil)).src))]
o.order = [visualOrder('אב 12 גד').join(''), visualOrder('(אב)').join(''), visualOrder('שָׁל').length]
o.wrap = wrapLines('אחת שתיים שלוש\nארבע', 60, { width: s => s.length * 10 })
o.ticks = [ticks([12, 19, 8]), ticks([-4, 7]), ticks([0]), ticks([1250, 9800])]
o.slices = slices(
  cleanObject({
    kind: 'chart',
    labels: Array.from({ length: 10 }, (_, i) => 'ק' + i),
    series: [{ values: [5, -1, 4, 3, 3, 2, 2, 1, 1, 1] }]
  })
).map(x => [x.name, x.v])

// ---- בחיבור ----
await app.file.newDoc('plain')
await w(500)
const v = app.view
const text = 'המחבר כותב במחברת קטע לדוגמה ובשוליים מצרף הערה קצרה המבהירה את סדר הדברים. '
const P = n => S.nodes.paragraph.create({ id: newId() }, S.text(text.repeat(n)))
v.dispatch(v.state.tr.replaceWith(0, v.state.doc.content.size, [P(1), P(3)]))
const caret = () => v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, 5)))
const images = (doc = v.state.doc) => {
  const out = []
  doc.descendants((n, pos) => {
    if (n.type.name === 'image') out.push({ n, pos, s: n.attrs.shape })
  })
  return out
}
const dlg = () => document.querySelector('.dlg')
const ok = async () => {
  const count = images().length
  dlg().querySelector('.dlg-foot .pri').click()
  await until(() => !dlg())
  await w(100)
  return images().length - count
}
const type = (sel, value) => {
  const f = dlg().querySelector(sel)
  f.value = value
  f.dispatchEvent(new Event('input', { bubbles: true }))
}
// מהגלריה: הצורה נכנסת מיד, אחרי הפסקה של הסמן
caret()
document.querySelector('.rtab[data-tab=insert]').click()
await w(200)
document.querySelector('[data-tool=objectshapes]').click()
await w(150)
document.querySelector('.ribbon-panel [data-object=star]').click()
await until(() => images().length)
o.star = images().map(x => [x.s.kind, x.s.type, v.state.doc.resolve(x.pos).index(0), x.n.attrs.width, x.n.attrs.natW])
o.noPanel = !document.querySelector('.ribbon-panel')
// לחיצה כפולה פותחת את הצורה: שינוי צורה, צבע וטקסט, וביטול אחד מחזיר
await w(200)
v.dom.querySelector('figure.img img').dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true }))
await until(dlg)
o.editor = [dlg().querySelector('h2').textContent, dlg().querySelector('.shape-pick[aria-pressed=true]').dataset.object]
dlg().querySelector('[data-object=callout]').click()
type('textarea', 'שלום')
type('[aria-label="רוחב בס״מ"]', '6')
await ok()
o.edited = [images().length, images()[0].s.type, images()[0].s.text, images()[0].s.w, images()[0].n.attrs.width]
o.inFile = /<text[^>]*direction="rtl"[^>]*>שלום/.test(svgOf(images()[0].n.attrs.src))
undo(v.state, v.dispatch)
o.undone = images()[0].s.type
// גודל בס״מ בלי שמירת היחס: הצורה מצוירת מחדש במידות החדשות, ולא נמתחת כתמונה
runCommand('image_size')
await until(dlg)
;[...dlg().querySelectorAll('.chk-row')]
  .find(x => /נעילה/.test(x.textContent))
  .querySelector('input')
  .click()
type('[aria-label="רוחב בס״מ"]', '8')
await ok()
await w(200)
o.resized = [images()[0].s.w, images()[0].s.h, images()[0].n.attrs.stretch, images()[0].n.attrs.natW]
undo(v.state, v.dispatch)
// תיבת טקסט: הגובה גדל עם הטקסט; שינוי הרוחב מצייר מחדש, והאות נשארת באותו גודל
caret()
runCommand('text_box')
await until(dlg)
type('textarea', text.repeat(4))
o.boxAdded = await ok()
const boxNode = () => images().find(x => x.s.kind === 'text')
const before = boxNode()
const letters = src => +/font-size="([\d.]+)"/.exec(svgOf(src))[1]
const seen = x => (letters(x.n.attrs.src) * x.n.attrs.width) / x.n.attrs.natW
v.dispatch(v.state.tr.setSelection((await import('prosemirror-state')).NodeSelection.create(v.state.doc, before.pos)))
const handle = v.nodeDOM(before.pos).querySelector('.ih-w'),
  hb = handle.getBoundingClientRect()
handle.dispatchEvent(new PointerEvent('pointerdown', { clientX: hb.x, clientY: hb.y, bubbles: true }))
window.dispatchEvent(new PointerEvent('pointermove', { clientX: hb.x - 40, clientY: hb.y }))
window.dispatchEvent(new PointerEvent('pointerup', { clientX: hb.x - 40, clientY: hb.y }))
await until(() => boxNode().s.w !== before.s.w)
o.box = [
  before.s.h > 15,
  boxNode().s.w > before.s.w + 10,
  boxNode().s.h < before.s.h,
  Math.abs(seen(boxNode()) / seen(before) - 1) < 0.01
]
// כתב מעוצב
caret()
runCommand('word_art')
await until(dlg)
type('textarea', 'ספר הזכרון')
dlg().querySelector('[data-id=shadow]').click()
dlg().querySelector('[data-id=up]').click()
await ok()
const art = images().find(x => x.s.kind === 'art')
o.art = [art.s.art, art.s.warp, art.s.w > art.s.h, (svgOf(art.n.attrs.src).match(/<text /g) || []).length]
// תרשים, עם הדבקת טבלה
caret()
runCommand('chart_insert')
await until(dlg)
const cell = dlg().querySelector('[data-at="-1,0"]')
const data = new DataTransfer()
data.setData('text/plain', 'שנה א\tשנה ב\n1,200\t900\n800\t-50\n')
cell.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }))
type('[aria-label="כותרת התרשים"]', 'תרומות')
await ok()
const chart = images().find(x => x.s.kind === 'chart')
o.chart = [chart.s.title, chart.s.labels, chart.s.series.map(r => [r.name, ...r.values])]

// ---- פקודות של תמונה על צורה ----
const { NodeSelection } = await import('prosemirror-state')
v.dispatch(v.state.tr.setSelection(NodeSelection.create(v.state.doc, chart.pos)))
runCommand('image_tone_gray')
await w(80)
runCommand('image_rotate_right')
await w(80)
o.onShape = [
  images().find(x => x.s.kind === 'chart').n.attrs.tone,
  images().find(x => x.s.kind === 'chart').n.attrs.rot
]
document.querySelectorAll('.toast').forEach(t => t.remove())
undo(v.state, v.dispatch)

// ---- עמודים ----
const host = document.createElement('div')
host.style.cssText = 'position:absolute;left:-30000px;top:0'
const stage = host.cloneNode()
document.body.append(host, stage)
const r = await layoutDocument(v.state.doc, app.meta, host, stage)
const shown = [...stage.querySelectorAll('figure.img img')]
await Promise.all(shown.map(i => i.decode()))
o.pages = [r.fallback || 'lines', shown.length, shown.every(i => i.getBoundingClientRect().width > 20)]
host.remove()
stage.remove()

// ---- שמירה, טקסט ו־Word ----
const facts = doc =>
  images(doc).map(x => [x.s?.kind, x.s?.type || x.s?.art || x.s?.chart, Math.round(x.n.attrs.width), x.n.attrs.alt])
const same = (a, b) => (JSON.stringify(a) === JSON.stringify(b) ? 'same' : [a, b])
const mine = facts()
o.kinds = mine
const saved = parseFile(JSON.stringify(serializeTab(app.tab)))
o.saved = [
  same(
    images(saved.doc).map(x => x.n.attrs),
    images().map(x => x.n.attrs)
  ),
  saved.copyOnly
]
o.txt = exportText(v.state.doc, app.meta).match(/\[תמונה[^\]]{0,30}/g)
await prepareImages(v.state.doc)
const bytes = await exportDOCX(v.state.doc, app.meta).blob.arrayBuffer()
const read = zipParts(bytes)
const media = read.names().filter(n => n.startsWith('word/media/'))
o.media = media
const png = await read(media[0], true)
const shot = new Image()
shot.src = URL.createObjectURL(new Blob([png], { type: 'image/png' }))
await shot.decode()
// לתרשים אין תמונה בקובץ: הוא נכתב כתרשים של Word (v394shapes)
o.dpi = Math.round((shot.naturalWidth / images().find(x => x.s.kind !== 'chart').s.w) * 25.4)
const back = await readDocx(bytes)
o.word = same(facts(back.doc), mine)
o.wordText = same(
  images(back.doc).map(x => x.s?.text || x.s?.title || ''),
  images().map(x => x.s?.text || x.s?.title || '')
)
return o
