// The page inside the Word pane when the engine of Roshem is chosen: lays out the document that the add-in sent and
// shows one page of it. The add-in keeps the buttons, the page number and the document itself.
import { schema } from './src/doc/schema.js'
import { normalizeMeta } from './src/io/storage.js'
import { userPrefs } from './src/ctx/prefs.js'
import { layoutDocument } from './src/layout/choose.js'
import { docOffset, sourceOffset } from './places.js'

const $ = id => document.getElementById(id),
  desk = $('desk'),
  sheet = $('sheet'),
  mark = Object.assign(document.createElement('div'), { id: 'mark' }),
  send = message => window.chrome.webview.postMessage(message),
  PERCENT = [0, 100, 125, 150, 175, 200, 250]
userPrefs.prefs = { layoutEngine: 'lines' }

let shown = null, // { doc, result, places: block id → { from, label }, turn }
  reuse = {},
  wanted = null,
  busy = false,
  index = 0,
  zoom = 1,
  options = { wheel: true, click: true },
  turnedAt = 0

/** Where a place in the text of Word is: the block and the offset in it */
function placeOf(at) {
  let id = null
  for (const [key, place] of shown.places) {
    if (place.from > at) break
    id = key
  }
  const node = id && shown.blocks.get(id)
  return node ? { id, off: docOffset(node, at - shown.places.get(id).from, shown.places.get(id).label) } : null
}

function fit(home) {
  const page = sheet.querySelector('.page')
  if (!page) return
  const w = page.offsetWidth,
    h = page.offsetHeight,
    x = home ? 1 : (desk.scrollLeft + desk.clientWidth / 2) / (sheet.offsetWidth || 1),
    y = home ? 0 : (desk.scrollTop + desk.clientHeight / 2) / (sheet.offsetHeight || 1),
    room = desk.offsetWidth - 4,
    tall = desk.offsetHeight - 4,
    bar = desk.offsetWidth - desk.clientWidth || 17
  let wide = room
  if (!zoom) wide = Math.min(room, (tall * w) / h)
  else {
    if ((room * h) / w > tall || zoom > 1) wide -= bar
    wide = (wide * PERCENT[zoom]) / 100
  }
  const scale = Math.max(0.05, wide / w)
  page.style.transform = `scale(${scale})`
  Object.assign(sheet.style, { width: w * scale + 'px', height: h * scale + 'px' })
  desk.style.overflow = zoom ? 'auto' : 'hidden'
  desk.scrollLeft = home ? desk.scrollWidth : x * sheet.offsetWidth - desk.clientWidth / 2
  desk.scrollTop = home ? 0 : y * sheet.offsetHeight - desk.clientHeight / 2
}

function show(i, { bottom = false, caret = null } = {}) {
  const pages = shown.result.pages,
    turned = i !== index || !sheet.contains(pages[i])
  index = Math.max(0, Math.min(pages.length - 1, i))
  shown.result.draw(index)
  if (!sheet.contains(pages[index])) sheet.replaceChildren(shown.result.style, pages[index], mark)
  fit(turned)
  if (bottom) desk.scrollTop = desk.scrollHeight
  point(caret)
}

/** Marks the line of the caret */
function point(caret) {
  mark.style.display = 'none'
  if (!caret) return
  const pieces = [...sheet.querySelectorAll(`[data-flow-id="${CSS.escape(caret.id)}"]`)],
    piece = pieces.findLast(p => +p.dataset.from <= caret.off) || pieces[0]
  if (!piece) return
  let left = sourceOffset(shown.blocks.get(caret.id), caret.off, +piece.dataset.from, true)
  const walk = document.createTreeWalker(piece, NodeFilter.SHOW_TEXT, n =>
    n.parentElement.closest('.nmark,.hnum') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT
  )
  let node = walk.nextNode()
  for (let next; left > node?.length && (next = walk.nextNode()); node = next) left -= node.length
  const line = node?.parentElement.closest('.ln') || piece,
    r = line.getBoundingClientRect(),
    o = sheet.getBoundingClientRect()
  Object.assign(mark.style, {
    display: 'block',
    left: r.left - o.left + 'px',
    top: r.top - o.top + 'px',
    width: r.width + 'px',
    height: r.height + 'px'
  })
  const d = desk.getBoundingClientRect()
  if (r.top < d.top + 8 || r.bottom > d.bottom - 8) desk.scrollTop += r.top - d.top - desk.clientHeight / 3
}

async function layout() {
  if (busy) return
  busy = true
  while (wanted) {
    const ask = wanted,
      start = performance.now()
    wanted = null
    try {
      const doc = schema.nodeFromJSON(ask.book.doc),
        meta = normalizeMeta(ask.book.meta),
        blocks = new Map(doc.children.map(b => [b.attrs.id, b]))
      const result = await layoutDocument(doc, meta, $('measure'), document.createElement('div'), {
        reuse,
        lazy: i => i === ask.page,
        stale: () => !!wanted
      })
      // The earlier engine of Roshem draws all the pages at once.
      result.draw ||= () => false
      shown = { doc, result, blocks, places: new Map(ask.source.map(([id, from, label]) => [id, { from, label }])) }
      const { page } = meta.layout
      $('paper').textContent = `@page{size:${page.w}mm ${page.h}mm;margin:0}`
      const caret = ask.caret >= 0 ? placeOf(ask.caret) : null,
        at = caret && result.pageOf ? result.pageOf(caret.id, caret.off) : null
      show(at ?? ask.page, { caret })
      send({
        type: 'done',
        turn: ask.turn,
        pages: result.pages.length,
        page: index,
        ms: Math.round(performance.now() - start)
      })
    } catch (e) {
      if (e.stale) continue
      reuse = {}
      send({ type: 'error', turn: ask.turn, text: String(e.message || e) })
    }
  }
  busy = false
}

function drawAll() {
  for (let i = 0; i < shown.result.pages.length; i++) shown.result.draw(i)
  $('print-root').replaceChildren(
    shown.result.style.cloneNode(true),
    ...shown.result.pages.map(p => {
      const copy = p.cloneNode(true)
      copy.style.transform = ''
      return copy
    })
  )
}

const handle = {
  doc(m) {
    wanted = m
    layout()
  },
  caret(m) {
    if (!shown || wanted) return
    const caret = placeOf(m.at),
      at = caret && shown.result.pageOf?.(caret.id, caret.off)
    show(at ?? index, { caret })
    send({ type: 'at', page: index })
  },
  show: m => shown && show(m.page, { bottom: m.bottom }),
  zoom(m) {
    zoom = m.zoom
    if (shown) fit(false)
    mark.style.display = 'none'
  },
  options: m => (options = m),
  async print() {
    drawAll()
    await document.fonts.ready
    send({ type: 'printable' })
  },
  printed: () => $('print-root').replaceChildren()
}
window.chrome.webview.addEventListener('message', e => handle[e.data.type]?.(e.data))

/** The place in the text of Word under the pointer, or -1 */
function sourceAt(x, y) {
  const under = document.elementFromPoint(x, y),
    note = under?.closest('[data-nid]')
  if (note) {
    for (const [id, block] of shown.blocks) {
      let at = -1
      block.forEach((child, off) => {
        if (child.type.name === 'note' && child.attrs.id === note.dataset.nid) at = off
      })
      if (at >= 0) return shown.places.get(id).from + sourceOffset(block, at) - shown.places.get(id).label
    }
    return -1
  }
  const piece = under?.closest('[data-flow-id]'),
    range = document.caretRangeFromPoint(x, y),
    place = piece && shown.places.get(piece.dataset.flowId)
  if (!place || !range || !piece.contains(range.startContainer)) return -1
  // The characters of the piece before the pointer, without the marks of notes.
  let count = 0
  const walk = document.createTreeWalker(piece, NodeFilter.SHOW_TEXT)
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const own = !n.parentElement.closest('.nmark,.hnum')
    if (n === range.startContainer) {
      if (own) count += range.startOffset
      break
    }
    if (own) count += n.length
  }
  const block = shown.blocks.get(piece.dataset.flowId),
    before = sourceOffset(block, +piece.dataset.from)
  return place.from + Math.max(0, before + sourceOffset.after(block, +piece.dataset.from, count) - place.label)
}
let clicked = 0
desk.addEventListener('click', e => {
  e.preventDefault()
  desk.focus()
  clearTimeout(clicked)
  if (!shown || !options.click || e.detail > 1) return
  const at = sourceAt(e.clientX, e.clientY)
  // A double click changes the zoom and does not go to Word.
  if (at >= 0) clicked = setTimeout(() => send({ type: 'jump', at, whole: e.shiftKey }), 260)
})
desk.addEventListener('dblclick', () => {
  clearTimeout(clicked)
  send({ type: 'fit' })
})
desk.addEventListener(
  'wheel',
  e => {
    if (e.ctrlKey) {
      e.preventDefault()
      return send({ type: 'zoomStep', by: -Math.sign(e.deltaY) })
    }
    if (!options.wheel || e.shiftKey || !e.deltaY) return
    const end = desk.scrollHeight - desk.clientHeight,
      // The notch that reaches an edge stops there. Only the next one turns the page.
      by = e.deltaY > 0 ? (desk.scrollTop >= end - 1 ? 1 : 0) : desk.scrollTop <= 1 ? -1 : 0
    if (!by) return (turnedAt = e.timeStamp - 200)
    e.preventDefault()
    if (e.timeStamp - turnedAt < 350) return
    turnedAt = e.timeStamp
    send({ type: 'turn', by, bottom: by < 0 })
  },
  { passive: false }
)
document.addEventListener('keydown', e => {
  const by = { PageDown: 1, PageUp: -1 }[e.key]
  if (by) send({ type: 'turn', by, bottom: false })
  else if (e.key === 'Home' || e.key === 'End') send({ type: 'edge', end: e.key === 'End' })
  else return
  e.preventDefault()
})
new ResizeObserver(() => {
  if (shown) fit(false)
  mark.style.display = 'none'
}).observe(desk)
document.addEventListener('contextmenu', e => e.preventDefault())
send({ type: 'ready' })
