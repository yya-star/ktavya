// חלק מהמחלקה LeafletView – השיטות מצטרפות אליה ב־leafview.js (composeParts).
// עכבר ומקלדת, עריכת טקסט בתוך מסגרת. השיטות הועברו כמות שהן מ־leafview.js.
import { TextSelection } from 'prosemirror-state'
import { docState } from '../../../ctx/doc.js'
import { services } from '../../../ctx/services.js'
import { events } from '../../../ctx/events.js'
import { el } from '../../../util.js'
import { storyRanges, chainOf } from '../../../leaflet/model.js'
import { leafKey } from '../../../leaflet/plugin.js'
import { round } from './shared.js'

export class LVInput {
  // ---------- עכבר ומקלדת ----------
  onDown(e) {
    const fe = e.target.closest('.ly-frame')
    // השוליים והידית מזיזים את המסגרת, גם בזמן כתיבה בתוכה
    if (e.target.closest('.ly-ring,.ly-grip') && !this.linkFrom) {
      e.preventDefault()
      this.grab(fe, e)
      return
    }
    if (e.target.closest('.moveable-control-box')) return
    if (this.editing) {
      if (fe && fe.dataset.id === this.editing.id) return
      this.exitEdit()
    }
    if (this.linkFrom && fe) {
      e.preventDefault()
      this.finishLink(fe.dataset.id)
      return
    }
    this.linkFrom = null
    this.pane.classList.remove('ly-linking')
    if (!fe) {
      this.group.clear()
      this.select(null)
      this.scroller.focus({ preventScroll: true })
      return
    }
    this.scroller.focus({ preventScroll: true })
    // Shift/Ctrl+לחיצה – בחירה של כמה מסגרות (ליישור ולפיזור)
    if ((e.shiftKey || e.ctrlKey || e.metaKey) && this.sel) {
      e.preventDefault()
      const id = fe.dataset.id
      if (this.group.size === 0) this.group.add(this.sel)
      if (this.group.has(id) && id !== this.sel) this.group.delete(id)
      else this.group.add(id)
      this.markGroup()
      return
    }
    if (!this.group.has(fe.dataset.id)) this.group.clear()
    this.markGroup()
    if (this.sel !== fe.dataset.id) {
      this.select(fe.dataset.id, false)
      // גרירה מיד בלחיצה הראשונה
      this.grab(fe, e)
    }
  }
  // הידיות נקשרות למסגרת מעט אחרי הלחיצה, ולכן הגרירה מתחילה רק אז, ורק אם העכבר עדיין לחוץ
  async grab(node, e) {
    if (e.button !== 0) return
    let down = true
    const up = () => (down = false)
    window.addEventListener('mouseup', up, { once: true, capture: true })
    // ציור שממתין אחרי הקלדה מחליף את המסגרת, ולכן הוא נדחה כבר מהלחיצה ולא רק מתחילת הגרירה
    this.busy = true
    let mv
    try {
      mv = await this.ensureMoveable()
      await this.setTarget(node)
      // Moveable מחליף מסגרת רק בציור הבא, וגרירה שמתחילה לפני כן מתבטלת
      for (let i = 0; i < 2; i++) await new Promise(r => requestAnimationFrame(r))
    } finally {
      this.busy = false
      window.removeEventListener('mouseup', up, { capture: true })
    }
    if (down && node.isConnected) mv.dragStart(e)
    else if (this.editing) this.endGrab()
  }
  // בזמן כתיבה הידיות מוצגות רק במהלך ההזזה, ואחריה הסמן חוזר לטקסט
  endGrab() {
    this.setTarget(null)
    docState.view.focus()
  }
  onDbl(e) {
    if (this.editing && e.target.closest('.ly-ring,.ly-grip')) return
    const fe = e.target.closest('.ly-frame')
    if (!fe) return
    const f = this.frame(fe.dataset.id)
    if (!f) return
    if (f.type === 'text') this.enterEdit(f, e)
    else if (f.type === 'image') this.pickImage(f)
  }
  onKey(e) {
    if (this.editing) {
      if (e.key === 'Escape') {
        e.preventDefault()
        this.exitEdit()
      }
      return
    }
    // ביטול וביצוע מחדש – במקשים הגלובליים (services.handleKey), שהאירוע ממשיך אליהם; כאן רק לא נותנים לדפדפן לטפל בהם
    const mod = e.ctrlKey || e.metaKey
    if (mod && (e.key === 'z' || e.key === 'Z' || e.code === 'KeyZ' || e.key === 'y' || e.code === 'KeyY')) {
      e.preventDefault()
      return
    }
    const f = this.frame(this.sel)
    if (!f) return
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault()
      this.deleteFrame()
      return
    }
    if (e.key === 'Escape') {
      this.select(null)
      return
    }
    if (e.key === 'Enter' && f.type === 'text') {
      e.preventDefault()
      this.enterEdit(f)
      return
    }
    const d = e.shiftKey ? 5 : 1,
      mv = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] }[e.key]
    if (mv && !f.lock) {
      e.preventDefault()
      this.commit(() => {
        f.x = round(f.x + mv[0])
        f.y = round(f.y + mv[1])
      })
    }
  }
  select(id, target = true) {
    this.sel = id
    for (const n of this.canvas.querySelectorAll('.ly-frame')) n.classList.toggle('ly-sel', n.dataset.id === id)
    if (target) this.setTarget(id ? this.frameEl(id) : null)
    this.placeGrip()
    this.drawBar()
    events.emit('selection')
  }

  // ---------- עריכת טקסט בתוך המסגרת ----------
  enterEdit(f, ev) {
    const chain = chainOf(docState.meta, f.story),
      first = chain[0] || f
    const view = docState.view
    const r = storyRanges(view.state.doc).get(f.story)
    if (!r) {
      services.toast('הטקסט של המסגרת חסר במסמך')
      return
    }
    this.editing = { id: first.id, story: f.story }
    this.sel = null
    this.setTarget(null)
    const tr = view.state.tr.setMeta(leafKey, f.story).setMeta('addToHistory', false)
    const { from } = view.state.selection
    if (from < r.from || from > r.to)
      tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(r.to - 1, r.from + 1))))
    view.dispatch(tr)
    this.render()
    if (ev) {
      try {
        const hit = view.posAtCoords({ left: ev.clientX, top: ev.clientY })
        if (hit) view.dispatch(view.state.tr.setSelection(TextSelection.near(view.state.doc.resolve(hit.pos))))
      } catch (e) {}
    }
    view.focus()
    this.drawBar()
  }
  mountEditor() {
    const node = this.frameEl(this.editing.id)
    if (!node) {
      this.exitEdit()
      return
    }
    const view = docState.view
    if (!this.home) this.home = view.dom.parentNode
    node.classList.add('ly-editing')
    const box = node.querySelector('.ly-cols')
    box.replaceChildren(el('div', { class: 'ly-edit-host' }, view.dom))
    for (const f of chainOf(docState.meta, this.editing.story))
      if (f.id !== this.editing.id) this.frameEl(f.id)?.classList.add('ly-cont')
  }
  exitEdit(rerender = true) {
    if (!this.editing) return
    const view = docState.view
    if (this.home && view.dom.parentNode !== this.home) this.home.append(view.dom)
    const story = this.editing.story
    this.editing = null
    if (leafKey.getState(view.state)) view.dispatch(view.state.tr.setMeta(leafKey, null).setMeta('addToHistory', false))
    if (rerender) {
      this.render()
      // אם הטקסט כבר לא נכנס – מודיעים מיד, לא רק בהדפסה
      const o = this.overflowList().find(x => this.frame(x.id)?.story === story)
      if (o)
        services.toast(`הטקסט לא נכנס למסגרת (עמוד ${o.page + 1}). אפשר להגדיל אותה או לקשר מסגרת להמשך.`, [
          { label: 'מסגרת המשך', run: () => this.autoContinue(o.id) },
          {
            label: 'קישור למסגרת קיימת',
            run: () => {
              this.select(o.id)
              this.startLink()
            }
          }
        ])
    }
  }
}
