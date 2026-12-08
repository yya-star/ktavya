// סביבת העבודה: החלוניות (מבנה, כתיבה, שולחן ביאורים, עמודים), המחיצה ביניהן, התצוגות והזום
import { app } from '../ctx.js'
import { el } from '../util.js'
import { closeNote } from '../editor/notes.js'

const clampZoom = z => Math.max(0.5, Math.min(2.5, z))

export class Workspace {
  constructor() {
    this.outlinePane = el('div', { class: 'outline' })
    this.paper = el('div', { class: 'paper' })
    this.editorPane = el('div', { class: 'editor-pane' }, this.paper)
    this.deskPane = el('div', { class: 'desk-pane hidden' })
    this.pagesPane = el('div', { class: 'pages-pane' })
    // לשונית שליפה בקצה חלונית הצד: לחיצה מחביאה או שולפת את החלונית
    this.sideHandle = el('button', { class: 'side-handle', title: 'הצגה/הסתרה של חלונית הצד (Ctrl+\\)', onclick: () => this.toggleOutline() }, el('span', {}, 'מבנה · ביאורים'))
    this.divider = el('div', { class: 'pane-resizer', role: 'separator', tabindex: '0', title: 'רוחב חלון הכתיבה', 'aria-label': 'רוחב חלון הכתיבה' })
    // 2.4: ידית לשינוי רוחב חלונית הצד (גרירה, חצים, לחיצה כפולה = רוחב רגיל); הרוחב נשמר ב־prefs.sideWidth
    this.sideResizer = el('div', { class: 'side-resizer', role: 'separator', tabindex: '0', 'aria-orientation': 'vertical', title: 'גרירה: הקטנה או הגדלה של חלונית הצד (לחיצה כפולה: רוחב רגיל)', 'aria-label': 'רוחב חלונית הצד' })
    this.el = el('div', { class: 'main' }, this.outlinePane, this.sideResizer, this.sideHandle, this.editorPane, this.deskPane, this.divider, this.pagesPane)
    this.el.style.setProperty('--write-frac', app.prefs.writeFrac || .5)
    this.installDivider()
    this.installSideResizer()
    this.pinch = 0; this.pinchFrame = 0
  }

  // רכיבים שנוצרים אחרי החלוניות
  attach({ status, pv, outline, desk }) { Object.assign(this, { status, pv, outline, desk }) }

  // ---------- מחיצה בין הכתיבה לעמודים ----------
  splitSize(value) {
    const v = Math.max(.24, Math.min(.76, value))
    this.el.style.setProperty('--write-frac', v)
    app.prefs.writeFrac = v; app.savePrefs()
  }
  installDivider() {
    const d = this.divider
    d.onpointerdown = e => { d.setPointerCapture(e.pointerId); e.preventDefault() }
    d.onpointermove = e => {
      if (!d.hasPointerCapture(e.pointerId)) return
      const r = this.editorPane.getBoundingClientRect()
      this.splitSize((r.right - e.clientX) / (this.editorPane.clientWidth + this.pagesPane.clientWidth))
    }
    d.onkeydown = e => { if (['ArrowRight', 'ArrowLeft'].includes(e.key)) { this.splitSize((app.prefs.writeFrac || .5) + (e.key === 'ArrowLeft' ? .03 : -.03)); e.preventDefault() } }
  }

  // ---------- רוחב חלונית הצד ----------
  static SIDE_DEFAULT = 270
  static SIDE_MIN = 170
  sideWidth(px, save = true) {
    const max = Math.max(Workspace.SIDE_MIN, Math.min(640, Math.round(window.innerWidth * .5)))
    const w = px == null ? null : Math.round(Math.max(Workspace.SIDE_MIN, Math.min(max, px)))
    if (w == null) this.el.style.removeProperty('--side-w'); else this.el.style.setProperty('--side-w', w + 'px')
    this.sideResizer.setAttribute('aria-valuenow', String(w || Workspace.SIDE_DEFAULT))
    if (save) { app.prefs.sideWidth = w; app.savePrefs() }
    return w
  }
  installSideResizer() {
    const d = this.sideResizer, pane = this.outlinePane
    if (app.prefs.sideWidth) this.sideWidth(app.prefs.sideWidth, false)
    let start = null
    d.onpointerdown = e => { d.setPointerCapture(e.pointerId); e.preventDefault(); start = { x: e.clientX, w: pane.getBoundingClientRect().width, rtl: getComputedStyle(this.el).direction === 'rtl' }; document.body.classList.add('side-resizing') }
    d.onpointermove = e => {
      if (!start || !d.hasPointerCapture(e.pointerId)) return
      const dx = e.clientX - start.x
      this.sideWidth(start.w + (start.rtl ? -dx : dx), false)
    }
    const end = e => { if (!start) return; start = null; document.body.classList.remove('side-resizing'); app.prefs.sideWidth = parseInt(this.el.style.getPropertyValue('--side-w')) || null; app.savePrefs() }
    d.onpointerup = end; d.onpointercancel = end
    d.ondblclick = () => this.sideWidth(null)
    d.onkeydown = e => {
      if (!['ArrowRight', 'ArrowLeft'].includes(e.key)) return
      const rtl = getComputedStyle(this.el).direction === 'rtl', grow = (e.key === 'ArrowLeft') === rtl
      this.sideWidth(pane.getBoundingClientRect().width + (grow ? 20 : -20)); e.preventDefault()
    }
  }

  // ---------- תצוגות ----------
  setView(v) {
    const was = app.prefs.view
    if (v === was) return this.applyLayout()
    if (v === 'notes' && app.activeInner && !app.activeInner.isDesk) closeNote(app.activeInner)
    if (v === 'notes') app.prefs.prevView = was
    app.prefs.view = v; app.savePrefs()
    this.applyLayout()
    if (v === 'notes') this.desk.show(); else if (this.desk.active) this.desk.hide()
    if (v === 'split' || v === 'pages') this.pv.run()
  }

  applyLayout() {
    const { view: v, outline, zoom } = app.prefs
    this.editorPane.classList.toggle('hidden', v === 'pages' || v === 'notes')
    this.pagesPane.classList.toggle('hidden', v === 'write' || v === 'notes')
    this.deskPane.classList.toggle('hidden', v !== 'notes')
    this.el.classList.toggle('split', v === 'split')
    this.outlinePane.classList.toggle('hidden', !outline)
    this.outlinePane.inert = !outline
    this.sideResizer.classList.toggle('hidden', !outline)
    this.sideHandle.classList.toggle('closed', !outline); this.sideHandle.setAttribute('aria-expanded', String(!!outline))
    this.status.sync({ view: v, zoom, outline })
    this.paper.style.zoom = zoom
    if (outline) this.outline.render()
  }

  toggleOutline() { app.prefs.outline = !app.prefs.outline; app.savePrefs(); this.applyLayout() }

  // ---------- זום ----------
  zoom(d) {
    const pv = this.pv
    if (app.prefs.view === 'pages') { if (d === 0) pv.fitWidth(); else pv.setZoom(pv.state.zoom + d * 0.1); return }
    app.prefs.zoom = d === 0 ? 1 : clampZoom(Math.round((app.prefs.zoom + d * 0.1) * 10) / 10)
    app.savePrefs(); this.applyLayout()
  }

  // צביטה בשתי אצבעות על משטח המגע (וגם Ctrl+גלגלת) מגדילה רק את המסמך שמתחת לסמן, לא את כל התוכנה.
  // הדפדפן מדווח על צביטה כ־wheel עם ctrlKey; ביטול ברירת המחדל מונע את הזום של הדפדפן.
  onWheel(e) {
    if (!e.ctrlKey) return
    e.preventDefault()
    const inPages = !!e.target.closest?.('.pages-pane')
    this.pinch += e.deltaY
    if (this.pinchFrame) return
    this.pinchFrame = requestAnimationFrame(() => {
      this.pinchFrame = 0
      const factor = Math.exp(-this.pinch / 300); this.pinch = 0
      if (inPages || app.prefs.view === 'pages') this.pv.setZoom(this.pv.state.zoom * factor)
      else { app.prefs.zoom = clampZoom(Math.round(app.prefs.zoom * factor * 100) / 100); app.savePrefs(); this.applyLayout() }
    })
  }

  installZoomGestures() {
    window.addEventListener('wheel', e => this.onWheel(e), { passive: false })
    // Ctrl+0 / Ctrl+= / Ctrl+- של הדפדפן עצמו לא יגדילו את הממשק: הפקודות של כתביא מטפלות בהם
    window.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && ['=', '+', '-', '0'].includes(e.key) && !e.defaultPrevented) { e.preventDefault(); this.zoom(e.key === '0' ? 0 : e.key === '-' ? -1 : 1) } })
  }
}
