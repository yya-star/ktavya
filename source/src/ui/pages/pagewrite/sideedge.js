// @ts-check
// הרחבת המקום של כותרות הצד בגרירה על הדף: קו וידית בגבול שבין הטקסט לכותרות, שמופיעים רק כשהעכבר שם.
// הגרירה משנה את השוליים שבחלון כותרות הצד, והטקסט מסתדר כשמשחררים. ביטול אחד מחזיר
import { docState } from '../../../ctx/doc.js'
import { editDocument } from '../../../commands/metaedit.js'
import { isSideHead, sideConf, sideMarginKeys } from '../../../doc/notelook.js'
import { el } from '../../../util.js'
import { printLayoutOn } from '../printlayout.js'
import { spineRight } from './mirror.js'
import { MM } from './shared.js'

const NEAR = 9 // פיקסלים על המסך מהגבול לתוך השוליים
const WIDTHS = [8, 80] // מ״מ, כמו בחלון כותרות הצד
const TEXT = 40 // מ״מ שנשארים לטקסט

/** @typedef {{ x: number, top: number, bottom: number, left: boolean, width: number }} Edge x ו־top בפיקסלים של המסך; width במ״מ */

/** הגבול שבעמוד שבגובה y, או null @param {any} pw PageWrite @param {number} y @returns {Edge | null} */
function edgeAt(pw, y) {
  const g = pw.geom(),
    ratio = pw.ratio(),
    box = pw.paper.getBoundingClientRect(),
    P = docState.meta.layout.page
  let k = 0
  for (let next = pw.pageTop(1); k + 1 < pw.pages.length && next != null && next <= y; next = pw.pageTop(k + 1)) k++
  const top = pw.pageTop(k)
  if (top == null || y > top + g.H * ratio) return null
  const left = pw.sideLeftAt((y - box.top) / ratio),
    mirrored = printLayoutOn() && P.mirror && !spineRight(docState.meta, k)
  return {
    x: left ? box.left + g.out * ratio : box.right - g.inn * ratio,
    top,
    bottom: top + g.H * ratio,
    left,
    width: left === mirrored ? P.inner : P.outer
  }
}

/** @param {number} mm */
function widen(mm) {
  editDocument(({ layout: { page } }, _tr) => {
    for (const k of sideMarginKeys(sideConf(docState.meta).side, page.mirror)) page[k] = mm
  })
}
function limits() {
  const P = docState.meta.layout.page,
    keys = sideMarginKeys(sideConf(docState.meta).side, P.mirror),
    other = keys.length > 1 ? 0 : keys[0] === 'inner' ? P.outer : P.inner,
    most = (P.w - TEXT - other - (P.gutter || 0)) / keys.length
  return [WIDTHS[0], Math.max(WIDTHS[0], Math.min(WIDTHS[1], Math.floor(most)))]
}

/** @param {any} pw PageWrite */
export function installSideEdge(pw) {
  const tip = el('span', { class: 'pw-edge-tip' }),
    grip = el('i', { class: 'pw-edge-grip' }),
    line = el('div', { class: 'pw-side-edge', title: 'גרירה מרחיבה את המקום של כותרות הצד', hidden: true }, grip, tip)
  pw.paper.append(line)
  /** @type {Edge | null} */
  let edge = null
  let dragging = false
  const hide = () => {
    if (!dragging) line.hidden = true
  }
  /** @param {number} x במסך */
  const putAt = x => {
    const box = pw.paper.getBoundingClientRect()
    line.style.left = (x - box.left) / pw.ratio() + 'px'
  }
  const ready = () => {
    const { meta, view } = docState
    return pw.active && view && !meta.word && meta.systems.some(isSideHead) && pw.margin.querySelector('.pw-side')
  }
  pw.paper.addEventListener('mousemove', e => {
    if (dragging || e.target === line || line.contains(e.target)) return
    edge = !e.buttons && ready() ? edgeAt(pw, e.clientY) : null
    const into = edge && (edge.left ? edge.x - e.clientX : e.clientX - edge.x)
    if (!edge || into === null || into < 0 || into > NEAR) return hide()
    const box = pw.paper.getBoundingClientRect(),
      ratio = pw.ratio()
    line.style.top = (edge.top - box.top) / ratio + 'px'
    line.style.height = (edge.bottom - edge.top) / ratio + 'px'
    line.style.setProperty('--grip', (e.clientY - edge.top) / ratio + 'px')
    line.dataset.side = edge.left ? 'l' : 'r'
    tip.textContent = Math.round(edge.width) + ' מ״מ'
    line.hidden = false
    putAt(edge.x)
  })
  pw.paper.addEventListener('mouseleave', hide)
  line.addEventListener('mouseleave', hide)
  line.addEventListener('mousedown', e => {
    e.preventDefault()
    e.stopPropagation()
  })
  line.addEventListener('pointerdown', e => {
    if (e.button || !edge || dragging) return
    const from = edge,
      { tab } = docState,
      [least, most] = limits(),
      unit = MM * pw.ratio() * (from.left ? 1 : -1)
    let width = from.width
    dragging = true
    line.classList.add('on')
    const move = ev => {
      const mm = Math.round(from.width + (ev.clientX - e.clientX) / unit)
      width = Math.max(least, Math.min(most, mm))
      tip.textContent = width + ' מ״מ'
      putAt(from.x + (width - from.width) * unit)
    }
    const end = ev => {
      for (const [name, f] of handlers) window.removeEventListener(name, f, true)
      dragging = false
      line.classList.remove('on')
      hide()
      const moved = Math.abs(ev.clientX - e.clientX) > 1
      if (ev.type === 'pointerup' && moved && docState.tab === tab && width !== from.width) widen(width)
    }
    // Esc עוזב את הגבול במקומו
    const key = ev => {
      if (ev.key !== 'Escape') return
      ev.preventDefault()
      ev.stopPropagation()
      end(ev)
    }
    /** @type {[string, (ev: any) => void][]} */
    const handlers = [
      ['pointermove', move],
      ['pointerup', end],
      ['pointercancel', end],
      ['keydown', key]
    ]
    for (const [name, f] of handlers) window.addEventListener(name, f, true)
  })
}
