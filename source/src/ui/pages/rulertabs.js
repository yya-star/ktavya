// @ts-check
// תחנות הטאב בסרגל, כמו ב־Word: לחיצה על הסרגל מוסיפה תחנה מהסוג שנבחר בכפתור שבקצה, גרירה מזיזה, גרירה אל מחוץ
// לסרגל מסירה, ולחיצה כפולה פותחת את חלון הטאבים. מוצגות התחנות של הפסקה שבתחילת הבחירה (שלה, או של הסגנון שלה);
// שינוי חל על כל הפסקאות שבבחירה, ובכל אחת שאר התחנות נשארות. כל פעולה היא צעד ביטול אחד.
import { docState } from '../../ctx/doc.js'
import { eachTextblock } from '../../commands/format.js'
import { canWrite } from '../../commands/transaction.js'
import { parseTabs, TAB_ALIGNS, tabsOf } from '../../doc/paraframe.js'
import { tabsAttr } from '../../doc/tabplan.js'
import { lineEndOf } from '../../layout/tabfit.js'
import { el, MM } from '../../util.js'

/** @typedef {ReturnType<typeof parseTabs>[number]} Stop */
const OFF = 14 // פיקסלים מעבר לסרגל: התחנה מוסרת
const NEAR = 0.6 // מ״מ: אותה תחנה
const cm = mm => (Math.round(mm) / 10).toLocaleString('he-IL', { maximumFractionDigits: 1 }) + ' ס״מ'
const nameOf = align => TAB_ALIGNS.find(([key]) => key === align)?.[1] || ''

// הצורה של Word: הרגל פונה לצד שהטקסט נכתב אליו. foot – לאיזה צד הטקסט ממשיך (1- שמאלה)
const SHAPES = {
  start: foot => `M6 1v8h${5 * foot}`,
  end: foot => `M6 1v8h${-5 * foot}`,
  center: () => 'M6 1v8M1.5 9h9',
  decimal: () => 'M6 1v8M1.5 9h9M9 4.5h.6'
}
const glyph = (align, foot) =>
  `<svg viewBox="0 0 12 11" width="12" height="11" aria-hidden="true"><path d="${(SHAPES[align] || SHAPES.start)(foot)}"/></svg>`

export class RulerTabs {
  /** @param {any} ruler הסרגל (ui/pages/ruler.js): הקו, ההודעה והמידות שלו */
  constructor(ruler) {
    this.ruler = ruler
    this.kind = 'start'
    this.picker = el('button', {
      type: 'button',
      class: 'ruler-kind',
      onmousedown: e => e.preventDefault(),
      onclick: () => {
        const at = TAB_ALIGNS.findIndex(([key]) => key === this.kind)
        this.kind = TAB_ALIGNS[(at + 1) % TAB_ALIGNS.length][0]
        this.drawPicker()
      }
    })
    this.drawPicker()
    ruler.el.append(this.picker)
    ruler.track.addEventListener('pointerdown', e => this.add(e))
    ruler.track.addEventListener('dblclick', e => {
      const mark = e.target.closest?.('.ruler-tab')
      if (mark) import('../dialogs/tabstops.js').then(m => m.tabsDialog(+mark.dataset.pos))
    })
  }
  drawPicker(foot = -1) {
    this.picker.innerHTML = glyph(this.kind, foot)
    this.picker.title = `סוג הטאב שלחיצה על הסרגל מוסיפה: ${nameOf(this.kind)}. לחיצה כאן מחליפה`
    this.picker.setAttribute('aria-label', this.picker.title)
  }

  /** התחנות של הפסקה, עם המקום המוצג: תחנת סוף מהחלון הישן עומדת תמיד בסוף השורה @returns {(Stop & { at: number })[]} */
  stops(g) {
    const [block] = g.blocks,
      dom = docState.view.nodeDOM(block.pos),
      list = parseTabs(tabsOf(block.node, docState.meta))
    return list.map(t => ({ ...t, at: t.align === 'end' && !t.fixed && dom ? lineEndOf(dom) : t.pos }))
  }

  /** הסימנים לציור בסרגל @param {any} g המידות של הסרגל */
  marks(g) {
    this.drawPicker(g.rtl === false ? 1 : -1)
    if (!g.unit) return []
    const px = MM * g.scale
    return this.stops(g).map(stop => {
      const mark = this.mark(stop, g.startEdge + g.dir * stop.at * px, g)
      mark.addEventListener('pointerdown', e => this.start(e, mark, stop, g))
      return mark
    })
  }
  mark(stop, x, g) {
    const title = `טאב: ${nameOf(stop.align)}, ${cm(stop.at)}. גרירה מזיזה, גרירה אל מחוץ לסרגל מסירה, לחיצה כפולה – חלון הטאבים`
    return el('div', {
      class: 'ruler-tab',
      style: { left: x + 'px' },
      title,
      'aria-label': title,
      'data-pos': String(stop.pos),
      'data-align': stop.align,
      html: glyph(stop.align, g.dir)
    })
  }

  // לחיצה על מקום ריק בסרגל, בתוך רוחב הטקסט
  add(e) {
    const { g } = this.ruler
    if (e.button !== 0 || !g?.unit || !canWrite(docState.view)) return
    if (e.target.closest('.ruler-h, .ruler-gap, .ruler-tab')) return
    const x = this.ruler.x(e.clientX)
    if (x <= g.boxL || x >= g.boxR) return
    const mark = this.mark({ pos: 0, at: 0, align: this.kind }, x, g)
    this.ruler.track.append(mark)
    this.start(e, mark, null, g)
    this.move(e)
  }

  /** @param {PointerEvent} e @param {HTMLElement} mark @param {Stop | null} stop null – תחנה חדשה @param {any} g */
  start(e, mark, stop, g) {
    if (e.button !== 0 || !canWrite(docState.view)) return
    e.preventDefault()
    e.stopPropagation()
    this.ruler.drag = { kind: 'tab' } // הסרגל אינו מצויר מחדש באמצע הגרירה
    this.drag = { mark, stop, g, x0: e.clientX, y0: e.clientY, moved: !stop, off: false, pos: null }
    const move = ev => this.move(ev),
      end = ev => {
        window.removeEventListener('pointermove', move)
        window.removeEventListener('pointerup', end)
        window.removeEventListener('pointercancel', end)
        this.finish(ev.type === 'pointercancel')
      }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', end)
  }

  move(e) {
    const d = this.drag
    if (!d) return
    if (!d.moved && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 3) return
    d.moved = true
    const { g } = d,
      box = this.ruler.el.getBoundingClientRect(),
      x = Math.max(g.boxL, Math.min(g.boxR, this.ruler.x(e.clientX))),
      step = e.altKey ? 0.1 : 1, // Alt – בלי קפיצה למ״מ שלם, כמו ב־Word
      mm = ((x - g.startEdge) * g.dir) / (MM * g.scale)
    d.off = e.clientY < box.top - OFF || e.clientY > box.bottom + OFF
    d.pos = Math.max(1, Math.round(mm / step) * step)
    const shown = g.startEdge + g.dir * d.pos * MM * g.scale
    d.mark.style.left = shown + 'px'
    d.mark.classList.toggle('off', d.off)
    this.ruler.showAt(shown, d.off ? 'הסרת הטאב' : cm(d.pos))
  }

  finish(cancelled) {
    const d = this.drag
    this.drag = this.ruler.drag = null
    this.ruler.hideGuide()
    if (!cancelled && d?.moved && (d.stop || !d.off)) this.change(d.stop, d.off ? null : d.pos)
    else if (d && !d.stop) d.mark.remove()
    this.ruler.queue()
  }

  /** @param {Stop | null} old התחנה שזזה או מוסרת @param {number | null} pos המקום החדש במ״מ, או null להסרה */
  change(old, pos) {
    const view = docState.view,
      { meta } = docState,
      { state } = view,
      tr = state.tr
    if (!canWrite(view)) return
    const at = (t, mm) => Math.abs(t.pos - mm) < NEAR
    eachTextblock(state, (node, start) => {
      if (!('tabs' in node.attrs)) return
      const list = parseTabs(tabsOf(node, meta)).filter(t => !(old && at(t, old.pos)) && !(pos != null && at(t, pos)))
      if (pos != null) list.push({ align: this.kind, leader: 'none', ...old, pos, fixed: true })
      const tabs = tabsAttr(
        list.sort((a, b) => a.pos - b.pos),
        node,
        meta
      )
      if (tabs !== node.attrs.tabs) tr.setNodeMarkup(start, null, { ...node.attrs, tabs })
    })
    if (tr.docChanged) view.dispatch(tr.setMeta('closeHistory$', true))
    view.focus()
  }
}
