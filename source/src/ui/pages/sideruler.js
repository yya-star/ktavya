// @ts-check
// הסרגל האנכי בצד חלון הכתיבה, כמו ב־Word: השוליים העליונים והתחתונים של העמוד שעל המסך, בגרירה.
// מוצג יחד עם הסרגל האופקי (ruler.js), רק בפריסת הדפסה. כל גרירה היא פעולה אחת, כמו שינוי בחלון ההגדרות
import { docState } from '../../ctx/doc.js'
import { events } from '../../ctx/events.js'
import { editorHooks } from '../../ctx/editor.js'
import { services } from '../../ctx/services.js'
import { el, MM } from '../../util.js'
import { printLayoutOn } from './printlayout.js'

const STEP = 0.5, // מ״מ
  MIN = 5,
  MAX = 100
/** @typedef {'top' | 'bottom'} Edge */

export class SideRuler {
  /** @param {import('../shell/workspace.js').Workspace} ws @param {() => boolean} shown הסרגלים מוצגים */
  constructor(ws, shown) {
    this.ws = ws
    this.shown = shown
    this.el = el('div', { class: 'vruler', role: 'toolbar', 'aria-label': 'סרגל אנכי', hidden: true })
    this.guide = el('div', { class: 'vruler-guide', hidden: true })
    this.tip = el('div', { class: 'ruler-tip vruler-tip', hidden: true })
    ws.el.append(this.el, this.guide, this.tip)
    this.queued = false
    /** @type {null | { edge: Edge, y: number, mm: number, start: number }} */
    this.drag = null
    const later = () => this.queue()
    for (const e of ['meta', 'pagewrite', 'tab', 'ribbon', 'view-changed', 'selection']) events.on(e, later)
    ws.editorPane.addEventListener('scroll', later, { passive: true })
    new ResizeObserver(later).observe(ws.editorPane)
    new ResizeObserver(later).observe(ws.paper)
  }

  queue() {
    if (this.queued || this.drag) return
    this.queued = true
    requestAnimationFrame(() => {
      this.queued = false
      this.draw()
    })
  }

  /** העמוד שבאמצע המסך: הקצה העליון שלו והשוליים, בפיקסלים של המסך */
  geometry() {
    const pw = services.pageWrite
    if (!this.shown() || !docState.view || !printLayoutOn() || !pw?.active || !pw.pages.length) return null
    const pane = this.ws.editorPane.getBoundingClientRect(),
      middle = pane.top + pane.height / 2
    let k = pw.currentPage()
    while (k + 1 < pw.pages.length && (pw.pageTop(k + 1) ?? Infinity) < middle) k++
    const g = pw.pages[k].g || pw.geom(),
      scale = this.ws.paper.getBoundingClientRect().width / (this.ws.paper.offsetWidth || 1) || 1,
      top = pw.pageTop(k)
    return top == null ? null : { pane, scale, top, height: g.H * scale, above: g.top * scale, below: g.bottom * scale }
  }

  draw() {
    const g = this.geometry()
    this.el.hidden = !g
    if (!g) return
    const { pane, scale, top, height, above, below } = g,
      head = this.ws.editorPane.querySelector('.ruler:not([hidden])')?.getBoundingClientRect().height || 0,
      box = this.ws.el.getBoundingClientRect(),
      at = y => y - pane.top - head
    Object.assign(this.el.style, {
      top: pane.top - box.top + head + 'px',
      height: pane.height - head + 'px',
      right: box.right - pane.right + 'px'
    })
    const first = at(top + above),
      last = at(top + height - below),
      parts = [
        el('div', { class: 'vruler-page', style: { top: at(top) + 'px', height: height + 'px' } }),
        el('div', { class: 'vruler-text', style: { top: first + 'px', height: Math.max(0, last - first) + 'px' } })
      ],
      half = 5 * MM * scale
    // שנתות מתחילת הטקסט, לשני הכיוונים
    if (half > 2) {
      const from = -Math.floor(above / half),
        to = Math.floor((height - above) / half)
      for (let i = from; i <= to; i++) {
        const whole = i % 2 === 0
        parts.push(
          el(
            'span',
            { class: 'vruler-tick' + (whole ? '' : ' half'), style: { top: first + i * half + 'px' } },
            whole && i ? String(Math.abs(i / 2)) : ''
          )
        )
      }
    }
    parts.push(this.handle('top', first, 'השוליים העליונים'), this.handle('bottom', last, 'השוליים התחתונים'))
    this.el.replaceChildren(...parts)
  }

  /** @param {Edge} edge @param {number} y @param {string} title */
  handle(edge, y, title) {
    const h = el('div', { class: 'vruler-h', 'data-edge': edge, style: { top: y + 'px' }, title: title + ' – גרירה' })
    h.addEventListener('pointerdown', e => this.start(e, h, edge))
    return h
  }

  /** @param {PointerEvent} e @param {HTMLElement} handle @param {Edge} edge */
  start(e, handle, edge) {
    if (e.button !== 0) return
    e.preventDefault()
    e.stopPropagation()
    const start = docState.meta.layout.page[edge]
    this.drag = { edge, y: e.clientY, start, mm: start }
    try {
      handle.setPointerCapture(e.pointerId)
    } catch {
      // אירוע בלי מצביע פעיל (למשל מבדיקה) – הגרירה עובדת גם בלי לכידה
    }
    const stop = new AbortController(),
      { signal } = stop
    handle.addEventListener('pointermove', ev => this.move(ev), { signal })
    for (const type of ['pointerup', 'pointercancel'])
      handle.addEventListener(
        type,
        () => {
          stop.abort()
          this.finish()
        },
        { signal }
      )
  }
  /** @param {PointerEvent} e */
  move(e) {
    const g = this.geometry(),
      d = this.drag
    if (!g || !d) return
    const moved = (e.clientY - d.y) / (MM * g.scale)
    d.mm = Math.max(MIN, Math.min(MAX, Math.round((d.start + (d.edge === 'top' ? moved : -moved)) / STEP) * STEP))
    const box = this.ws.el.getBoundingClientRect(),
      y = e.clientY - box.top + 'px'
    this.guide.style.top = this.tip.style.top = y
    this.tip.style.right = this.el.style.right
    this.tip.textContent = (Math.round(d.mm) / 10).toLocaleString('he-IL') + ' ס״מ'
    this.guide.hidden = this.tip.hidden = false
  }
  finish() {
    const d = this.drag
    this.drag = null
    this.guide.hidden = this.tip.hidden = true
    if (d && d.mm !== d.start) {
      docState.meta.layout.page[d.edge] = d.mm
      editorHooks.metaChanged()
    }
    this.queue()
  }
}
