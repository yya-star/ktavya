// @ts-check
// ציורים, תמונות ותיבות טקסט ב"עמודי Word": לחיצה בוחרת, גרירה מזיזה, הידיות משנות גודל, והרשימה שמעליהם קובעת את
// הגלישה. הבחירה היא של העורך עצמו, ולכן מחיקה, העתקה וביטול עובדים כרגיל. המנוע אומר איפה האובייקט עומד.
import { NodeSelection } from 'prosemirror-state'
import { docState } from '../../ctx/doc.js'
import { el } from '../../util.js'
import { isReadOnly } from '../../editor/finaldoc.js'
import { drawingWrap } from '../../word/wordmode/drawingPlace.js'

/** @typedef {import('../../word/wordmode/drawingPlace.js').Place} Place */
/** @typedef {{ path: number[], off: number, page: number, inside: boolean, floating: boolean, box: boolean,
 *   rect: [number, number, number, number], origin: [number, number] }} Hit */

const WRAPS = [
  ['inline', 'בשורה עם הטקסט'],
  ['square', 'טקסט מסביב'],
  ['topBottom', 'טקסט מעל ומתחת'],
  ['behind', 'מאחורי הטקסט'],
  ['front', 'לפני הטקסט']
]
const HANDLES = ['nw', 'ne', 'sw', 'se', 'e', 'w', 'n', 's'],
  MOVED = 3,
  SMALLEST = 8

/** @param {any} node */
export const isObject = node =>
  !!node && /^(word_object|image|inline_image)$/.test(node.type.name) && !node.attrs.grid && !node.attrs.math

export class PageObjects {
  /** @param {import('./view.js').WordPages} pages */
  constructor(pages) {
    this.pages = pages
    this.frame = el('div', { class: 'op-frame wp-object' })
    for (const h of HANDLES) {
      const handle = el('div', { class: 'ih ih-' + h })
      handle.addEventListener('mousedown', e => {
        if (e.button) return
        e.preventDefault()
        e.stopPropagation()
        this.start(e, h)
      })
      this.frame.append(handle)
    }
    this.wrap = /** @type {HTMLSelectElement} */ (
      el(
        'select',
        { class: 'wp-wrap', 'aria-label': 'גלישת טקסט', onchange: () => this.setWrap() },
        ...WRAPS.map(([value, name]) => el('option', { value }, name))
      )
    )
    this.wrap.addEventListener('mousedown', e => e.stopPropagation())
    /** @type {{ pos: number, hit: Hit } | null} */
    this.shown = null
  }

  /** ה־XML המקורי של האובייקט, או null כשהוא נכתב מחדש @param {any} node */
  raw(node) {
    const { wordPkg } = docState.tab
    return node.type.name === 'word_object' ? wordPkg?.objects?.[node.attrs.key] : wordPkg?.orig?.[node.attrs.id]?.[1]
  }
  /** הגלישה של עכשיו. '' – אובייקט שאי אפשר להזיז ולשנות כאן @param {any} node @param {Hit} hit */
  wrapOf(node, hit) {
    if (node.type.name === 'inline_image') return ''
    if (node.attrs.place?.wrap) return node.attrs.place.wrap
    const raw = this.raw(node)
    return raw ? drawingWrap(raw) || '' : hit.floating ? 'square' : 'inline'
  }

  /** לחיצה. אמת – היא של אובייקט @param {[number, number, number]} at @param {number} clicks @param {MouseEvent} e */
  async press(at, clicks, e) {
    const [hit] = await this.pages.engine.run([['object', ...at]])
    if (!hit) return false
    const pos = this.pages.objectAt(hit),
      { view } = docState,
      node = pos == null ? null : view.state.doc.nodeAt(pos)
    if (pos == null || !isObject(node)) return false
    // רקע שמאחורי הטקסט: רק לחיצה כפולה בוחרת אותו, כדי שלחיצה במקום ריק לא תזיז אותו
    const chosen = this.shown?.pos === pos
    if (!chosen && clicks < 2 && this.wrapOf(node, hit) === 'behind') return false
    view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, pos)))
    view.focus({ preventScroll: true })
    this.show(pos, hit)
    if (clicks === 2 && (chosen || this.wrapOf(node, hit) !== 'behind')) this.open(pos)
    // הכפתור עוד לחוץ: גרירה
    else if (this.pages.pressed && !isReadOnly()) this.start(e, '')
    return true
  }
  /** לחיצה כפולה פותחת את מה שנפתח בה בעורך: הטקסט של התיבה, או המאפיינים של התמונה @param {number} pos */
  open(pos) {
    const dom = docState.view.nodeDOM(pos)
    if (!(dom instanceof Element)) return
    const on = dom.querySelector('.wo-box, .wo-image, img') || dom
    on.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true }))
  }

  /** המסגרת של מה שמסומן עכשיו @param {import('prosemirror-state').Selection} sel */
  async draw(sel) {
    if (this.dragging) return
    const node = sel instanceof NodeSelection && isObject(sel.node) ? sel.node : null,
      spot = node && this.pages.objectSpot(sel.from),
      [hit] = spot ? await this.pages.engine.run([['objectAt', spot.path, spot.off, this.pages.near]]) : [null],
      now = docState.view.state.selection
    if (!now.eq(sel)) return
    if (hit) this.show(sel.from, hit)
    else this.hide()
  }
  hide() {
    this.shown = null
    this.frame.remove()
    this.wrap.remove()
  }
  /** @param {number} pos @param {Hit} hit */
  show(pos, hit) {
    const node = docState.view.state.doc.nodeAt(pos)
    if (!node || !this.pages.pages[hit.page]) return this.hide()
    this.shown = { pos, hit }
    const wrap = this.wrapOf(node, hit),
      able = !!wrap && !isReadOnly()
    this.frame.classList.toggle('wp-fixed', !able)
    this.put(hit.rect)
    this.pages.layer.append(this.frame)
    if (!able) return this.wrap.remove()
    this.wrap.value = wrap
    // גלישה לפי קו המתאר נשארת כמו שהיא, ואינה ברשימה
    if (wrap === 'tight') this.wrap.selectedIndex = -1
    this.pages.sheets.append(this.wrap)
  }
  /** @param {[number, number, number, number]} rect בנקודות, בעמוד של האובייקט */
  put([x, y, w, h]) {
    if (!this.shown) return
    const { page } = this.shown.hit,
      { scale } = this.pages,
      left = this.pages.left(page) + x * scale,
      top = this.pages.pages[page].top + y * scale
    Object.assign(this.frame.style, {
      left: left + 'px',
      top: top + 'px',
      width: w * scale + 'px',
      height: h * scale + 'px'
    })
    Object.assign(this.wrap.style, { left: left + 'px', top: Math.max(0, top - 34) + 'px' })
  }

  /** @param {MouseEvent} e @param {string} handle '' – הזזה */
  start(e, handle) {
    if (!this.shown) return
    const { pos, hit } = this.shown,
      node = docState.view.state.doc.nodeAt(pos),
      wrap = node && this.wrapOf(node, hit)
    if (!node || !wrap || (!handle && wrap === 'inline')) return
    const page = this.pages.pages[hit.page],
      [x, y, w, h] = hit.rect
    /** @type {[number, number, number, number]} */
    let rect = hit.rect
    const move = (/** @type {MouseEvent} */ m) => {
      const dx = (m.clientX - e.clientX) / this.pages.scale,
        dy = (m.clientY - e.clientY) / this.pages.scale
      if (!this.dragging && Math.hypot(dx, dy) * this.pages.scale < MOVED) return
      this.dragging = true
      rect = handle
        ? stretched(hit.rect, handle, dx, dy, !hit.box)
        : [within(x + dx, page.w - w), within(y + dy, page.h - h), w, h]
      this.put(rect)
    }
    const stop = () => {
      window.removeEventListener('mousemove', move)
      window.removeEventListener('mouseup', done)
      window.removeEventListener('keydown', cancel, true)
      const moved = this.dragging
      this.dragging = false
      return moved
    }
    const done = () => {
      if (!stop()) return
      const [nx, ny, nw, nh] = rect
      /** @type {Place} */
      const place = handle ? { w: round(nw), h: round(nh) } : {}
      if (wrap !== 'inline' && (nx !== x || ny !== y)) {
        place.x = round(nx - hit.origin[0])
        place.y = round(ny - hit.origin[1])
      }
      this.save(pos, place)
    }
    const cancel = (/** @type {KeyboardEvent} */ k) => {
      if (k.key !== 'Escape') return
      k.stopPropagation()
      k.preventDefault()
      stop()
      this.put(hit.rect)
    }
    window.addEventListener('mousemove', move)
    window.addEventListener('mouseup', done)
    window.addEventListener('keydown', cancel, true)
  }

  setWrap() {
    if (!this.shown) return
    const { pos, hit } = this.shown,
      wrap = /** @type {import('../../word/wordmode/drawingPlace.js').Wrap} */ (this.wrap.value),
      node = docState.view.state.doc.nodeAt(pos)
    if (!node) return
    const floats = this.wrapOf(node, hit) !== 'inline'
    // ציור שיוצא מהשורה נשאר במקום שבו הוא עומד
    this.save(pos, {
      wrap,
      ...(floats || wrap === 'inline'
        ? {}
        : { x: round(hit.rect[0] - hit.origin[0]), y: round(hit.rect[1] - hit.origin[1]) })
    })
    docState.view.focus({ preventScroll: true })
  }

  /** @param {number} pos @param {Place} change */
  save(pos, change) {
    const { view } = docState,
      node = view.state.doc.nodeAt(pos)
    if (!isObject(node) || !node) return
    const place = { ...node.attrs.place, ...change }
    /** @type {Record<string, any>} */
    const attrs = { ...node.attrs, place }
    // גם בשאר התצוגות האובייקט בגודל החדש
    if (node.type.name === 'word_object' && change.w && change.h && node.attrs.w)
      Object.assign(attrs, { w: mm(change.w), h: mm(change.h) })
    const tr = view.state.tr.setNodeMarkup(pos, null, attrs, node.marks)
    view.dispatch(tr.setSelection(NodeSelection.create(tr.doc, pos)))
  }
}

const round = (/** @type {number} */ n) => Math.round(n * 20) / 20
const mm = (/** @type {number} */ pt) => Math.round((pt / 72) * 2540) / 100
const within = (/** @type {number} */ n, /** @type {number} */ most) => Math.max(0, Math.min(Math.max(0, most), n))

/** @param {[number, number, number, number]} rect @param {string} handle @param {number} dx @param {number} dy
 * @param {boolean} keep לשמור על היחס בגרירה של פינה @returns {[number, number, number, number]} */
export function stretched([x, y, w, h], handle, dx, dy, keep) {
  let nw = handle.includes('e') ? w + dx : handle.includes('w') ? w - dx : w,
    nh = handle.includes('s') ? h + dy : handle.includes('n') ? h - dy : h
  nw = Math.max(SMALLEST, nw)
  nh = Math.max(SMALLEST, nh)
  if (keep && handle.length === 2) {
    const k = Math.max(nw / w, nh / h)
    nw = w * k
    nh = h * k
  }
  return [handle.includes('w') ? x + w - nw : x, handle.includes('n') ? y + h - nh : y, nw, nh]
}
