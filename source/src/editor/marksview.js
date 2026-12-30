// @ts-check
// סימני העיצוב (¶) שבתוך השורה: נקודה לרווח, חץ לטאב בכיוון הכתיבה, ° לרווח קשיח ו־↵ לשורה חדשה בפסקה.
// הם מצוירים על שכבה שקופה מעל החלק הנראה של דף הכתיבה, ולא בתוך הטקסט: כך הם לא מזיזים אותיות, לא נכנסים להדפסה,
// ובחיבור גדול מצוירים רק הסימנים שעל המסך. סימן סוף הפסקה – styles/03-editor.css
import { docState } from '../ctx/doc.js'
import { events } from '../ctx/events.js'

const SPARE = 240 // פיקסלים מעל המסך ומתחתיו, כדי שגלילה קצרה לא תדרוש ציור חדש
const LATER = 350 // אחרי שינוי: ציור נוסף כשהעמודים והטאבים התייצבו
const SIGNS = /[ \u00a0\t]/g

const shown = () => document.body.classList.contains('show-marks')

/** הבלוקים שבתחום הנראה, לפי סדרם בעורך @param {Element} editor @param {number} top @param {number} bottom */
function* blocksIn(editor, top, bottom) {
  const list = editor.children
  let lo = 0,
    hi = list.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (list[mid].getBoundingClientRect().bottom < top) lo = mid + 1
    else hi = mid
  }
  for (; lo < list.length && list[lo].getBoundingClientRect().top <= bottom; lo++) yield list[lo]
}

/** טקסט של המסמך, ולא של הממשק שבתוכו @param {Node} node */
function accept(node) {
  if (node.nodeType === 3) return NodeFilter.FILTER_ACCEPT
  const el = /** @type {Element} */ (node)
  if (el.tagName === 'BR')
    return el.classList.contains('ProseMirror-trailingBreak') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT
  // בתוך גבול של עמוד יש רק ממשק, חוץ מהטקסט של הביאורים
  if (el.classList.contains('pw-w'))
    return el.querySelector('.pw-txt') ? NodeFilter.FILTER_SKIP : NodeFilter.FILTER_REJECT
  if (el.matches('.pw-hd, .pw-ft, .pw-sep, .nl, figure, .word-object, .inpic')) return NodeFilter.FILTER_REJECT
  return NodeFilter.FILTER_SKIP
}

/** @param {CanvasRenderingContext2D} g @param {{ x: number, y: number }} from @param {{ top: number, bottom: number }} area */
function drawMarks(g, root, from, area) {
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, accept),
    range = document.createRange()
  for (let node = walk.nextNode(); node; node = walk.nextNode()) {
    const parent = node.parentElement
    if (!parent) continue
    if (node.nodeType === 1) {
      const r = /** @type {Element} */ (node).getBoundingClientRect()
      if (r.height) g.fillText('↵', r.left - from.x + (rtl(parent) ? -7 : 7), (r.top + r.bottom) / 2 - from.y)
      continue
    }
    const { data } = /** @type {Text} */ (node)
    if (!/[ \u00a0\t]/.test(data)) continue
    range.selectNodeContents(node)
    const all = range.getBoundingClientRect()
    if (all.bottom < area.top || all.top > area.bottom) continue
    const size = parseFloat(getComputedStyle(parent).fontSize) * scaleOf(parent)
    for (const m of data.matchAll(SIGNS)) {
      if (m[0] === '\t') {
        tabArrow(g, node, m.index, parent, from)
        continue
      }
      range.setStart(node, m.index)
      range.setEnd(node, m.index + 1)
      const r = range.getBoundingClientRect()
      if (!r.width) continue // רווח בסוף שורה שהדפדפן לא מציג
      const x = (r.left + r.right) / 2 - from.x,
        y = (r.top + r.bottom) / 2 - from.y
      g.beginPath()
      if (m[0] === ' ') {
        g.arc(x, y, Math.max(0.8, size * 0.055), 0, 7)
        g.fill()
      } else {
        g.arc(x, y - size * 0.2, Math.max(1.4, size * 0.1), 0, 7)
        g.stroke()
      }
    }
  }
}
const rtl = el => getComputedStyle(el).direction === 'rtl'
/** ההגדלה של דף הכתיבה (zoom) */
const scaleOf = el => {
  const paper = /** @type {HTMLElement | null} */ (el.closest('.paper'))
  return Number(paper?.style.zoom) || 1
}
function tabArrow(g, node, at, parent, from) {
  const range = document.createRange()
  range.setStart(node, at)
  range.setEnd(node, at + 1)
  // טאב שנמדד הוא רכיב בלי גובה משלו, על קו הבסיס
  const own = parent.classList.contains('tabch'),
    r = (own ? parent : range).getBoundingClientRect(),
    size = parseFloat(getComputedStyle(own ? parent.parentElement : parent).fontSize) * scaleOf(parent)
  if (r.width < 3) return
  const y = (own ? r.bottom - size * 0.28 : (r.top + r.bottom) / 2) - from.y,
    left = rtl(own ? parent.parentElement : parent),
    length = Math.min(r.width - 2, size * 1.6),
    start = left ? r.right - from.x - 1 : r.left - from.x + 1,
    end = left ? start - length : start + length,
    back = left ? 3 : -3
  g.beginPath()
  g.moveTo(start, y)
  g.lineTo(end, y)
  g.moveTo(end + back, y - 3)
  g.lineTo(end, y)
  g.lineTo(end + back, y + 3)
  g.stroke()
}

export function installMarks() {
  const layer = document.createElement('canvas')
  layer.className = 'marks-layer'
  layer.setAttribute('aria-hidden', 'true')
  let frame = 0,
    timer = 0,
    drawn = { top: 0, bottom: -1 } // התחום שכבר מצויר, במידות הגלילה

  function draw() {
    frame = 0
    const editor = docState.view?.dom,
      pane = /** @type {HTMLElement | null} */ (editor?.closest('.editor-pane') || null)
    if (!shown() || !editor || !pane?.clientHeight) return layer.remove()
    if (layer.parentElement !== pane) pane.append(layer)
    const top = Math.max(0, pane.scrollTop - SPARE),
      width = pane.clientWidth,
      height = Math.min(pane.clientHeight + 2 * SPARE, pane.scrollHeight - top),
      ratio = window.devicePixelRatio || 1
    Object.assign(layer.style, {
      top: top + 'px',
      left: pane.scrollLeft + 'px',
      width: width + 'px',
      height: height + 'px'
    })
    layer.width = Math.round(width * ratio)
    layer.height = Math.round(height * ratio)
    const g = layer.getContext('2d')
    if (!g) return
    const base = layer.getBoundingClientRect(),
      area = { top: base.top, bottom: base.bottom }
    g.scale(ratio, ratio)
    g.strokeStyle = g.fillStyle = getComputedStyle(layer).color
    g.lineWidth = 1
    g.font = '12px sans-serif'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    for (const block of blocksIn(editor, area.top, area.bottom))
      drawMarks(g, block, { x: base.left, y: base.top }, area)
    drawn = { top, bottom: top + height }
  }
  const soon = () => {
    if ((shown() || layer.isConnected) && !frame) frame = requestAnimationFrame(draw)
  }
  const refresh = () => {
    soon()
    clearTimeout(timer)
    if (shown()) timer = window.setTimeout(soon, LATER)
  }
  for (const name of ['doc', 'meta', 'tab', 'noteOpen', 'noteClose', 'pagewrite', 'marks', 'view-changed'])
    events.on(name, refresh)
  window.addEventListener('resize', refresh)
  const paper = document.querySelector('.paper')
  if (paper) new ResizeObserver(refresh).observe(paper) // גם שינוי של ההגדלה
  document.addEventListener(
    'scroll',
    e => {
      const pane = layer.parentElement
      if (!pane || e.target !== pane) return
      const near = SPARE / 3
      if (pane.scrollTop - near < drawn.top && drawn.top > 0) soon()
      else if (pane.scrollTop + pane.clientHeight + near > drawn.bottom && drawn.bottom < pane.scrollHeight) soon()
      else if (pane.scrollLeft !== parseFloat(layer.style.left)) soon()
    },
    { capture: true, passive: true }
  )
  document.fonts.ready.then(refresh)
  refresh()
}
