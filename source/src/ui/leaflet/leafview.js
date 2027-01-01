// חלון העלון – עמודים עם מסגרות חופשיות.
// ציור: מסגרות טקסט (שרשרות מקושרות, טורים, עטיפה סביב אובייקטים), תמונות, צורות ורקע עמוד.
// עריכה: בחירה, גרירה, שינוי גודל וסיבוב ב־Moveable (MIT), שכבות; לחיצה כפולה על מסגרת טקסט
// מכניסה לתוכה את העורך של רושם עצמו (docState.view) כשרק הסיפור שלה גלוי.
import { docState } from '../../ctx/doc.js'
import { events } from '../../ctx/events.js'
import { el, composeParts } from '../../util.js'
import { LVView } from './view/view.js'
import { LVInput } from './view/input.js'
import { LVActions } from './view/actions.js'
import { LVBar } from './view/bar.js'
// כאן הליבה (בנאי ומצב); שאר השיטות בתיקייה view/, ומצטרפות למחלקה בסוף הקובץ.

export class LeafletView {
  constructor(ws) {
    this.ws = ws
    this.canvas = el('div', { class: 'ly-canvas' })
    this.bar = el('div', { class: 'ly-bar' })
    // המעטפת תופסת את הגודל האמיתי אחרי הזום – כך אפשר לגלול לכל חלקי העמוד, והידיות נשארות צמודות
    this.sizer = el('div', { class: 'ly-sizer' }, this.canvas)
    this.scroller = el('div', { class: 'ly-scroll', tabindex: '0' }, this.sizer)
    this.pane = el('div', { class: 'leaf-pane hidden' }, this.bar, this.scroller)
    this.styleEl = el('style', {})
    this.pane.append(this.styleEl)
    this.sel = null
    this.editing = null
    this.zoom = 1
    this.linkFrom = null
    this.moveable = null
    this.mvLoading = null
    this.group = new Set()
    this.timer = 0
    this.scroller.addEventListener('mousedown', e => this.onDown(e))
    this.scroller.addEventListener('dblclick', e => this.onDbl(e))
    this.scroller.addEventListener('keydown', e => this.onKey(e))
    this.scroller.addEventListener('scroll', () => this.moveable?.updateRect())
    events.on('tab', () => {
      if (this.editing) this.exitEdit(false)
      this.sel = null
      this.group?.clear()
      this.sync()
    })
    events.on('meta', () => this.active && this.schedule(30))
    events.on('doc', () => this.active && !this.editing && this.schedule(180))
    window.addEventListener('resize', () => this.moveable?.updateRect())
    // כל שינוי גודל של החלון הפנימי (חלונית צד, סרגל, DPI) מזיז את העמודים – הידיות מתעדכנות מיד
    if (typeof ResizeObserver === 'function') {
      this.ro = new ResizeObserver(() => this.refreshHandles())
      this.ro.observe(this.scroller)
      this.ro.observe(this.sizer)
    }
    this.busy = false
  }

  // מיישר את מסגרת השליטה למסגרת האמיתית (גם אם האלמנט צויר מחדש)
  refreshHandles() {
    const mv = this.moveable
    if (!mv || this.busy) return
    const t = mv.target
    if (t && !t.isConnected) {
      const n = this.sel && this.frameEl(this.sel)
      mv.target = n || null
      mv.forceUpdate()
    }
    if (mv.target) mv.updateRect()
  }

  get L() {
    return docState.meta?.leaflet
  }
  get active() {
    return !!this.L
  }
}

// הצגה וציור, עכבר ומקלדת, פעולות, סרגל המאפיינים
composeParts(LeafletView, [LVView, LVInput, LVActions, LVBar])
