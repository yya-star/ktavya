// @ts-check
// כתיבה על הדף: שינוי גודל של תמונה, הזזת קו בין עמודות של טבלה, וגרירת ציון של ביאור – ישר על העמוד המעומד.
// במסמך סופי או פתוח לקריאה אפשר רק לסמן תמונה ולפתוח ביאור: שום גרירה לא מתחילה.
// בזמן הגרירה העמוד לא משתנה, ומוצגים רק מסגרת או קו. השינוי נכנס למסמך בשחרור, כפעולה אחת לביטול, והעימוד מתעדכן אחריו
import { NodeSelection } from 'prosemirror-state'
import { docState } from '../../ctx/doc.js'
import { services } from '../../ctx/services.js'
import { TableGrid } from '../../doc/tablegrid.js'
import { isReadOnly } from '../../editor/finaldoc.js'
import { findNote } from '../../editor/notes.js'
import { ImageView } from '../../editor/imageview.js'
import { moveNoteNode, wordEnd } from '../../editor/markermove.js'
import { isEditablePicture, pictureAttrs } from '../../editor/pictureplace.js'
import { isRtl, movedEdge, setWidths, shownWidths, zoomOf } from '../../editor/tablewidth.js'
import { el } from '../../util.js'

const HANDLES = ['ne', 'nw', 'se', 'sw', 'e', 'w']
const START = 5, // פיקסלים: פחות מזה הוא לחיצה ולא גרירה
  EDGE = 4, // מרחק מהקו של העמודה
  LEAST = 5 // אחוזים מרוחב הטקסט

/** @typedef {{ dom: HTMLElement, pos: number }} Found */

/** גרירה עד שחרור הכפתור. end מקבל null כשהעכבר לא זז, או כשהגרירה בוטלה ב־Esc
 * @param {MouseEvent} e @param {(ev: MouseEvent) => void} move @param {(ev: MouseEvent | null, clicked: boolean) => void} end */
export function track(e, move, end) {
  let moved = false
  const on = (/** @type {MouseEvent} */ ev) => {
    moved ||= Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) > START
    if (moved) move(ev)
  }
  const stop = (/** @type {MouseEvent | null} */ ev) => {
    window.removeEventListener('mousemove', on, true)
    window.removeEventListener('mouseup', up, true)
    window.removeEventListener('keydown', esc, true)
    end(moved ? ev : null, !moved && !!ev)
  }
  const up = (/** @type {MouseEvent} */ ev) => stop(ev)
  const esc = (/** @type {KeyboardEvent} */ ev) => {
    if (ev.key !== 'Escape') return
    ev.preventDefault()
    ev.stopPropagation()
    stop(null)
  }
  window.addEventListener('mousemove', on, true)
  window.addEventListener('mouseup', up, true)
  window.addEventListener('keydown', esc, true)
}

export class PageDrag {
  /** @param {import('./onpage.js').OnPage} page */
  constructor(page) {
    this.page = page
    this.frame = el('div', { class: 'op-frame' }, ...HANDLES.map(h => el('span', { class: 'ih ih-' + h, 'data-h': h })))
    page.wrap.addEventListener('mousemove', e => {
      if (!e.buttons) page.wrap.classList.toggle('col-resize-hover', page.active && !!this.edge(e))
    })
    page.wrap.addEventListener('dblclick', e => {
      if (!page.active || isReadOnly()) return
      const found = this.pictureAt(/** @type {Element} */ (e.target))
      if (found) this.edit(found)
    })
  }

  /** לחיצה בעמוד. true – היא שייכת לתמונה, לקו של טבלה או לציון @param {MouseEvent} e
   * @param {(() => void) | null} openNote מה שקורה בלחיצה רגילה על הציון */
  down(e, openNote) {
    const t = /** @type {HTMLElement} */ (e.target)
    if (t.closest('.op-frame')) return this.resize(e, t.dataset.h || '')
    const mark = /** @type {HTMLElement | null} */ (t.closest('.nmark[data-nid]'))
    if (mark && openNote) return this.dragMark(e, mark, openNote)
    if (openNote) return false
    const picture = this.pictureAt(t)
    if (picture) return this.select(picture)
    const edge = this.edge(e)
    return !!edge && this.dragEdge(e, edge)
  }

  // ---------- תמונה ----------
  /** התמונה של הגוף שבעמוד, והמקום שלה במסמך @param {Element} target @returns {Found | null} */
  pictureAt(target) {
    const dom = /** @type {HTMLElement | null} */ (target.closest('.inpic, figure[data-bid]'))
    if (!dom || !this.page.wrap.contains(dom)) return null
    const { doc } = docState.view.state
    if (dom.localName === 'figure') {
      let pos = -1
      doc.forEach((n, at) => void (n.attrs.id === dom.dataset.bid && isEditablePicture(n) && (pos = at)))
      return pos < 0 ? null : { dom, pos }
    }
    // בתוך שורה: המקום שלפני התמונה, לפי כיוון השורה
    const r = dom.getBoundingClientRect(),
      host = dom.closest('[data-bid]'),
      among = host ? this.page.drawnIn(host) : [],
      rtl = !!host && getComputedStyle(host).direction === 'rtl',
      at = this.page.near(among, rtl ? r.right - 1 : r.left + 1, (r.top + r.bottom) / 2)
    if (!at) return null
    const pos = this.page.toDoc(at),
      $pos = doc.resolve(pos)
    if (isEditablePicture($pos.nodeAfter)) return { dom, pos }
    return isEditablePicture($pos.nodeBefore) ? { dom, pos: pos - ($pos.nodeBefore?.nodeSize || 0) } : null
  }
  /** @param {Found} found */
  select({ dom, pos }) {
    const { view } = docState
    this.shown = dom
    view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, pos)))
    view.focus()
    this.page.draw()
    return true
  }
  /** @param {Found} found */
  edit({ pos }) {
    const { view } = docState
    if (view.state.doc.nodeAt(pos)?.attrs.shape) return import('../objects/open.js').then(m => m.editObject(view, pos))
    return import('../imagedlg.js').then(m => m.ImageDialog.open(view, pos))
  }

  wipe() {
    this.frame.remove()
  }
  /** הידיות סביב התמונה המסומנת. true – יש כזו, ואין סמן לצייר */
  draw() {
    const sel = docState.view.state.selection
    if (!(sel instanceof NodeSelection) || !isEditablePicture(sel.node)) return false
    const dom = !isReadOnly() && this.domOf(sel.from)
    if (!dom) return true
    this.shown = dom
    this.place(dom.getBoundingClientRect())
    this.page.layer.append(this.frame)
    return true
  }
  /** התמונה המסומנת בעמוד: זו שנלחצה, ואחרי עימוד חדש – זו שעומדת באותו מקום במסמך @param {number} pos */
  domOf(pos) {
    const { wrap } = this.page,
      same = d => d?.isConnected && wrap.contains(d) && this.pictureAt(d)?.pos === pos
    if (same(this.shown)) return /** @type {HTMLElement} */ (this.shown)
    const $pos = docState.view.state.doc.resolve(pos),
      id = $pos.nodeAfter?.isBlock ? $pos.nodeAfter.attrs.id : $pos.parent.attrs.id
    if (!id) return null
    const at = `[data-bid="${CSS.escape(id)}"]`
    return /** @type {HTMLElement[]} */ ([...wrap.querySelectorAll(`figure${at}, ${at} .inpic`)]).find(same) || null
  }
  /** @param {{ left: number, top: number, width: number, height: number }} box */
  place(box) {
    const base = this.page.wrap.getBoundingClientRect()
    Object.assign(this.frame.style, {
      left: box.left - base.left + 'px',
      top: box.top - base.top + 'px',
      width: box.width + 'px',
      height: box.height + 'px'
    })
  }

  /** @param {MouseEvent} e @param {string} handle */
  resize(e, handle) {
    const { view } = docState,
      { selection } = view.state,
      dom = this.shown
    if (!dom || !(selection instanceof NodeSelection) || !handle || isReadOnly()) return true
    const pos = selection.from,
      node = selection.node,
      attrs = pictureAttrs(view.state.doc, pos, docState.meta),
      box = dom.getBoundingClientRect(),
      // תמונה במרכז גדלה לשני הצדדים
      both = attrs.align === 'center' && attrs.wrap === 'none' ? 2 : 1,
      side = handle.includes('e') ? 1 : -1
    let width = attrs.width
    track(
      e,
      ev => {
        const wanted = (attrs.width * (box.width + side * both * (ev.clientX - e.clientX))) / box.width
        width = Math.max(LEAST, Math.min(100, Math.round(wanted * 2) / 2))
        const w = (box.width * width) / attrs.width,
          h = (box.height * width) / attrs.width,
          left = both === 2 ? box.left + (box.width - w) / 2 : side > 0 ? box.left : box.right - w
        this.place({ left, top: handle.startsWith('n') ? box.bottom - h : box.top, width: w, height: h })
        this.frame.dataset.size = Math.round(width) + '%'
      },
      ev => {
        delete this.frame.dataset.size
        if (ev && width !== attrs.width && view.state.doc.nodeAt(pos) === node)
          void ImageView.setWidth(view, () => pos, width)
        this.page.draw()
      }
    )
    return true
  }

  // ---------- עמודה של טבלה ----------
  /** התא שקו הסוף שלו נמצא ליד העכבר @param {MouseEvent} e */
  edge(e) {
    if (isReadOnly()) return null
    const cell = /** @type {HTMLElement | null} */ (
      /** @type {Element} */ (e.target).closest('.flow-piece td, .flow-piece th')
    )
    if (!cell || cell.closest('[data-nid], .toc, .index')) return null
    const r = cell.getBoundingClientRect(),
      rtl = isRtl(cell)
    return Math.abs(e.clientX - (rtl ? r.left : r.right)) <= EDGE ? { cell, rtl } : null
  }
  /** המקום במסמך של תא שבעמוד, לפי פסקה שבתוכו @param {HTMLElement} dom @returns {{ cell: number, table: number } | null} */
  cellPlace(dom) {
    const { doc } = docState.view.state,
      [inside] = this.page.drawnIn(dom),
      block = inside && this.page.blockOf(inside.id)
    if (!block) return null
    const $pos = doc.resolve(this.page.toDoc({ id: inside.id, ...block, index: 0 }))
    for (let d = $pos.depth; d > 1; d--)
      if (/cell$/.test($pos.node(d).type.spec.tableRole || ''))
        return { cell: $pos.before(d), table: $pos.before(d - 2) }
    return null
  }
  /** @param {MouseEvent} e @param {{ cell: HTMLElement, rtl: boolean }} edge */
  dragEdge(e, { cell, rtl }) {
    const at = this.cellPlace(cell),
      { view } = docState,
      table = at && view.state.doc.nodeAt(at.table)
    if (!at || !table) return false
    const own = new TableGrid(table).cellAt(at.cell - at.table - 1),
      drawn = /** @type {HTMLElement} */ (cell.closest('table'))
    if (!own) return false
    // הרוחב כמו שהוא בעמוד. שורה שבעמוד אחר נמדדת בעורך
    const sizes = new Map()
    for (const c of /** @type {NodeListOf<HTMLElement>} */ (drawn.querySelectorAll('td, th'))) {
      const place = this.cellPlace(c)
      if (place) sizes.set(place.cell, c.offsetWidth)
    }
    const widths = shownWidths(
        view,
        at.table,
        pos => sizes.get(pos) ?? /** @type {HTMLElement} */ (view.nodeDOM(pos)).offsetWidth
      ),
      total = widths.reduce((a, b) => a + b, 0),
      // טבלה רחבה מהעמוד מוצגת בו מוקטנת
      scale = zoomOf(drawn) * (drawn.offsetWidth / total || 1),
      box = drawn.getBoundingClientRect(),
      guide = el('div', { class: 'col-resize-guide' })
    Object.assign(guide.style, { top: box.top + 'px', height: box.height + 'px', left: e.clientX + 'px' })
    document.body.append(guide)
    track(
      e,
      ev => void (guide.style.left = ev.clientX + 'px'),
      ev => {
        guide.remove()
        if (!ev || view.state.doc.nodeAt(at.table) !== table) return
        const delta = ((ev.clientX - e.clientX) * (rtl ? -1 : 1)) / scale
        setWidths(view, at.table, movedEdge(widths, own.col + own.colspan - 1, delta))
      }
    )
    return true
  }

  // ---------- ציון ----------
  /** @param {MouseEvent} e @param {HTMLElement} mark @param {() => void} openNote */
  dragMark(e, mark, openNote) {
    const id = mark.dataset.nid || '',
      { view } = docState,
      from = findNote(view.state.doc, id)?.pos
    // ציון שבתוך ביאור נשאר בו
    if (from == null || isReadOnly() || mark.closest('.flow-notesbox') || insideNote(view.state.doc.resolve(from)))
      return false
    const bar = el('div', { class: 'marker-drop' }),
      { doc } = view.state
    /** @type {number | null} */
    let to = null
    track(
      e,
      ev => {
        document.body.classList.add('marker-dragging')
        const place = this.page.hit(ev.clientX, ev.clientY),
          pos = place && wordEnd(doc, this.page.toDoc(place)),
          c = pos != null && this.page.boxAt(pos)
        to = c ? pos : null
        if (!c) return bar.remove()
        Object.assign(bar.style, {
          left: c.x - 1 + 'px',
          top: c.top + 'px',
          height: Math.max(12, c.bottom - c.top) + 'px'
        })
        document.body.append(bar)
      },
      (ev, clicked) => {
        bar.remove()
        document.body.classList.remove('marker-dragging')
        if (clicked) return openNote()
        if (ev && to != null && view.state.doc === doc && moveNoteNode(view, from, to))
          services.toast('הציון הועבר, והביאור איתו')
      }
    )
    return true
  }
}

/** @param {import('prosemirror-model').ResolvedPos} $pos */
function insideNote($pos) {
  for (let d = $pos.depth; d > 0; d--) if ($pos.node(d).type.name === 'note') return true
  return false
}
