// תמונות וקבצים: גודל בס״מ בחלון, החלפה, דחיסה, שמירה כקובץ, טקסט חלופי מ־Word (גם בקובץ ישן של רושם),
// רוחב בטורים, מסמך Word שנערכו בו תמונות, והדפסת טקסט שעוטף תמונה
const { app } = await import('ky/src/ctx.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const { runCommand } = await import('ky/src/commands.js')
const { exportDOCX } = await import('ky/src/io/export.js')
const { readDocx, zipParts } = await import('ky/src/io/docx.js')
const { usedLook } = await import('ky/src/editor/picturefx.js')
const { NodeSelection } = await import('prosemirror-state')
const { undo } = await import('prosemirror-history')
const { zipSync } = await import('fflate')
const w = ms => new Promise(r => setTimeout(r, ms))
const o = {}
const until = async (f, n = 80) => {
  for (let i = 0; i < n; i++) {
    const x = f()
    if (x) return x
    await w(50)
  }
  return null
}
const paint = (width, height, type) => {
  const c = document.createElement('canvas')
  c.width = width
  c.height = height
  const g = c.getContext('2d')
  // רעש קבוע, כדי שלקובץ יהיה משקל של צילום
  const d = g.createImageData(width, height)
  for (let i = 0, n = 7; i < d.data.length; i++) {
    n = (n * 1103515245 + 12345) & 0x7fffffff
    d.data[i] = i % 4 === 3 ? 255 : (n >> 16) & 255
  }
  g.putImageData(d, 0, 0)
  return c.toDataURL(type, 0.95)
}
const src = paint(1200, 800, 'image/png'),
  photo = paint(1200, 800, 'image/jpeg')
const text = 'המחבר כותב במחברת קטע לדוגמה ובשוליים מצרף הערה קצרה המבהירה את סדר הדברים. '
const P = n => S.nodes.paragraph.create({ id: newId() }, S.text(text.repeat(n)))
const picture = (a = {}) => S.nodes.image.create({ id: newId(), src, natW: 1200, natH: 800, width: 50, ...a })
await app.file.newDoc('plain')
await w(500)
const v = app.view
const images = (doc = v.state.doc) => {
  const out = []
  doc.descendants((n, pos) => {
    if (n.type.name === 'image') out.push({ a: n.attrs, pos })
  })
  return out
}
const load = (...list) => {
  v.dispatch(v.state.tr.replaceWith(0, v.state.doc.content.size, [P(1), ...list, P(4)]))
  v.dispatch(v.state.tr.setSelection(NodeSelection.create(v.state.doc, images()[0].pos)))
}
const dlg = () => document.querySelector('.dlg')
const set = (label, value) => {
  const f = dlg().querySelector(`[aria-label="${label}"]`)
  if (f.type === 'checkbox') f.click()
  else {
    f.value = value
    f.dispatchEvent(new Event('input', { bubbles: true }))
    f.dispatchEvent(new Event('change', { bubbles: true }))
  }
}
const read = label => +dlg().querySelector(`[aria-label="${label}"]`).value
const ok = async () => {
  dlg().querySelector('.dlg-foot .pri').click()
  await until(() => !dlg())
  await w(60)
}
const toastText = () => [...document.querySelectorAll('.toast')].at(-1)?.textContent || ''

// ---- גודל בס״מ ----
load(picture())
const page = app.meta.layout.page,
  room = page.w - page.inner - page.outer
v.nodeDOM(images()[0].pos)
  .querySelector('img')
  .dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true }))
await until(dlg)
o.size = [read('רוחב בס״מ') === Math.round(room * 5) / 100, read('גובה בס״מ'), read('אחוז מהגודל המקורי')]
set('גובה בס״מ', 4)
o.locked = [read('רוחב בס״מ'), read('אחוז מרוחב הטקסט')]
const lock = [...dlg().querySelectorAll('.chk-row')].find(x => /נעילה/.test(x.textContent)).querySelector('input')
lock.click()
set('רוחב בס״מ', 9)
o.free = [read('גובה בס״מ'), read('רוחב בס״מ')]
await ok()
const one = images()[0].a,
  fig = v.dom.querySelector('figure.img .imgbox').getBoundingClientRect(),
  line = v.dom.querySelector('p').getBoundingClientRect().width
o.stretched = [one.stretch, Math.round((one.width * room) / 100) / 10, Math.round((fig.width / fig.height) * 100) / 100]
o.onPage = Math.abs((fig.width / line) * room - 90) < 0.5
undo(v.state, v.dispatch)
o.undo = [images()[0].a.width, images()[0].a.stretch]
// תמונה גבוהה מהעמוד לא חורגת ממנו
load(picture({ width: 100 }))
runCommand('image_size')
await until(dlg)
set('גובה בס״מ', 59)
o.tallest = [read('גובה בס״מ') * 10 <= page.h - page.top - page.bottom, read('רוחב בס״מ') * 10 <= room]
dlg().querySelector('.dlg-x').click()
await w(80)

// ---- החלפה ושמירה כקובץ ----
const files = []
const realClick = HTMLInputElement.prototype.click
HTMLInputElement.prototype.click = function () {
  if (this.type !== 'file') return realClick.call(this)
  const t = new DataTransfer()
  t.items.add(files.shift())
  this.files = t.files
  this.dispatchEvent(new Event('change'))
}
const bytesOf = u => Uint8Array.from(atob(u.split(',')[1]), c => c.charCodeAt(0))
load(picture({ rot: 90, line: 'solid', cropL: 10, caption: 'כיתוב' }))
files.push(new File([bytesOf(paint(300, 300, 'image/png'))], 'a.png', { type: 'image/png' }))
runCommand('image_replace')
await until(() => images()[0].a.natW === 300)
o.replaced = [
  images()[0].a.natW,
  images()[0].a.width,
  images()[0].a.cropL,
  images()[0].a.caption,
  usedLook(images()[0].a)
]
HTMLInputElement.prototype.click = realClick
let saved = null
const realLink = HTMLAnchorElement.prototype.click
HTMLAnchorElement.prototype.click = function () {
  saved = [this.download, this.href.slice(0, 5)]
}
runCommand('image_save')
await until(() => saved)
HTMLAnchorElement.prototype.click = realLink
o.savedAs = saved

// ---- דחיסה ----
load(picture({ cropT: 50 }), picture({ src: photo, width: 100 }), picture({ src: photo, width: 20, caption: 'קטנה' }))
const weight = () => images().reduce((sum, x) => sum + x.a.src.length, 0)
const full = weight(),
  boxes = () =>
    [...v.dom.querySelectorAll('figure.img .imgbox')].map(b => Math.round((b.offsetWidth / b.offsetHeight) * 100) / 100)
const shape = boxes()
runCommand('image_compress')
await until(dlg)
const selects = dlg().querySelectorAll('select')
o.scope = [...selects[0].options].map(x => x.textContent)
selects[0].value = 'all'
selects[0].dispatchEvent(new Event('change'))
selects[1].value = '96'
selects[1].dispatchEvent(new Event('change'))
await ok()
await w(200)
o.compressed = images().map(x => [x.a.natW, x.a.natH, x.a.cropT, x.a.width, x.a.src.slice(5, 15)])
o.lighter = weight() < full / 3
o.report = /נדחסו תמונות: 3\. הגודל ירד מ־[\d.]+ \S+ ל־[\d.]+ \S+\./.test(toastText())
o.sameShape = JSON.stringify(shape) === JSON.stringify(boxes())
undo(v.state, v.dispatch)
o.uncompressed = weight() === full

// ---- Word: טקסט חלופי, קובץ ישן של רושם, קובץ זר ----
load(
  picture({ wrap: 'around', align: 'right', caption: 'כיתוב ישן' }),
  P(1),
  picture({ anchor: 'top', caption: 'למעלה', alt: 'תיאור' })
)
const bytes = await exportDOCX(v.state.doc, app.meta).blob.arrayBuffer()
const parts = zipParts(bytes)
const rebuilt = async (change, drop = /^$/) => {
  const out = {}
  for (const name of parts.names()) {
    if (name.endsWith('/') || drop.test(name)) continue
    const data = await parts(name, true)
    out[name] =
      name === 'word/document.xml'
        ? new TextEncoder().encode(change(new TextDecoder().decode(data)))
        : new Uint8Array(data)
  }
  return zipSync(out).buffer
}
const words = async (buffer, opts) => images((await readDocx(buffer, opts)).doc).map(x => [x.a.caption, x.a.alt])
o.own = await words(bytes)
// בגרסאות קודמות הכיתוב נשמר רק בטקסט החלופי (descr), בלי title
o.older = await words(await rebuilt(x => x.replace(/ title="[^"]*"/g, '')))
o.foreign = await words(await rebuilt(x => x.replace(/ title="[^"]*"/g, ''), /^customXml\//))

// ---- טורים: אחוז מרוחב הטור ----
{
  const meta = JSON.parse(JSON.stringify(app.meta))
  meta.layout.body.columns = 2
  meta.layout.body.colGap = 8
  const two = await exportDOCX(v.state.doc, meta).blob.arrayBuffer()
  const xml = new TextDecoder().decode(await zipParts(two)('word/document.xml', true))
  const col = (room - 8) / 2
  o.columns = [
    [...xml.matchAll(/<wp:extent cx="(\d+)"/g)].map(m => Math.round((m[1] / 36000 / col) * 100)),
    images((await readDocx(two)).doc).map(x => Math.round(x.a.width))
  ]
}

// ---- מסמך Word (מצב תאימות): תמונה שלא נגעו בה נשמרת כמו במקור, ותמונה שסובבה נכתבת ונקראת חזרה ----
{
  const WM = await import('ky/src/word/wordmode.js')
  const { objectAttrs } = await import('ky/src/objects/node.js')
  const { newObject } = await import('ky/src/objects/model.js')
  load(picture({ alt: 'תיאור', line: 'solid', lineW: 3 }), P(1), picture({ src: photo }))
  const word = await exportDOCX(v.state.doc, app.meta).blob.arrayBuffer()
  const r = await readDocx(word.slice(0), { word: true }),
    meta = WM.wordMeta('בדיקה', r),
    pack = WM.wordPackage(new Uint8Array(word), r.word)
  const untouched = await WM.writeWordDocx(r.doc, meta, pack)
  const list = images(r.doc)
  let doc = r.doc
  const { EditorState } = await import('prosemirror-state')
  const state = EditorState.create({ doc })
  const tr = state.tr.setNodeMarkup(list[1].pos, null, { ...list[1].a, rot: 90, tone: 'gray' })
  tr.insert(
    tr.doc.content.size,
    S.nodes.image.create({ id: newId(), ...(await objectAttrs(newObject('shape', { type: 'star' }), meta)) })
  )
  const edited = await WM.writeWordDocx(tr.doc, meta, pack)
  const again = images((await readDocx(edited.bytes.buffer, { word: true })).doc)
  o.word = [
    [untouched.report.rewritten, untouched.report.images],
    [edited.report.rewritten, edited.report.images],
    again.map(x => [x.a.src.slice(5, 14), usedLook(x.a), Math.round(x.a.width)])
  ]
}

// ---- הדפסה: הטקסט נשבר ליד התמונה כמו על המסך, ולא נכנס תחתיה ----
load(picture({ wrap: 'around', align: 'left', width: 40, rot: 90 }))
await w(1200)
{
  const { services } = await import('ky/src/ctx/services.js')
  const { sheetContext, buildSheets } = await import('ky/src/ui/pages/printsheet.js')
  const host = document.createElement('div')
  document.body.append(host)
  buildSheets(sheetContext(services.pageWrite), [0], host)
  const lines = (p, k = 1) => {
    const r = document.createRange()
    r.selectNodeContents(p)
    return new Set(
      [...r.getClientRects()]
        .filter(x => x.width > 20)
        .map(x => Math.round((x.top - p.getBoundingClientRect().top) / k / 4))
    ).size
  }
  const ps = [...host.querySelectorAll('.standard-sheet p')].filter(p => p.textContent.length > 200)
  const mine = [...v.dom.querySelectorAll('p')].filter(p => p.textContent.length > 200)
  const f = host.querySelector('figure.img').getBoundingClientRect(),
    r = document.createRange()
  r.selectNodeContents(ps[0].lastChild)
  o.print = [
    lines(ps[0]) === lines(mine[0]),
    ![...r.getClientRects()].some(x => x.left < f.right - 1 && x.right > f.left && x.top < f.bottom - 2)
  ]
  host.remove()
}
return o
