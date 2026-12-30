// הערה שהציון שלה בתוך ביאור שבאזור עליון יותר: שייכת לעמוד שבו נמצא הציון שלה, ולא לעמוד שבו הביאור מתחיל.
// הסדר באזור התחתון נקבע לכן מעמוד לעמוד: קודם מה שהציון שלו כאן, ומה שהציון שלו בהמשך הביאור – בעמודים הבאים.
// כשהסדר משתנה, לאזור יש view: אותו אזור עם רשימת ביאורים אחרת, והוא נשמר במקום (at.lanes[i].view) עד לעמוד הבא
import { Stream } from './notes.js'

/** @param {any} lane @param {any[]} notes @param {number} upto עד איזה ביאור הסדר שונה מהסדר שבחיבור */
const makeView = (lane, notes, upto) => ({
  ...lane,
  notes,
  upto,
  stream: new Stream(notes, lane.m, lane.stream.width)
})

export class Inner {
  /** @param {any[]} lanes @param {boolean} on בעמודים מלאים בלבד (bookFill) */
  constructor(lanes, on) {
    this.lanes = lanes
    this.at = new Map() // ביאור → האזור שלו והמקום בו
    lanes.forEach((lane, i) => lane.side || lane.notes.forEach((b, n) => this.at.set(b, { lane: i, n })))
    // רק ציון באזור שמצויר לפני האזור של ההערה
    this.has = lanes.map((lane, i) => on && !lane.side && lane.notes.some(b => this.home(b)?.lane < i))
    this.any = this.has.some(Boolean)
    this.held = null // עד איפה הגיעו האזורים שהמקום שלהם נקבע בנפרד
  }

  /** הסדר משתנה רק באזורים שמ־first והלאה */
  only(first) {
    this.has = this.has.map((on, i) => on && i >= first)
    this.any = this.has.some(Boolean)
  }
  /** באזורים האלה הסדר נשאר כמו בחיבור @param {number[]} list */
  omit(list) {
    this.has = this.has.map((on, i) => on && !list.includes(i))
    this.any = this.has.some(Boolean)
  }
  /** מריץ את f כשהאזורים הראשונים הגיעו ל־ends @param {any[]} ends @param {() => any} f */
  during(ends, f) {
    this.held = ends
    try {
      return f()
    } finally {
      this.held = null
    }
  }

  home(b) {
    return b.inside && this.at.get(b.inside.note)
  }

  // הציון כבר מצויר, כשהאזורים שמעל הגיעו ל־ends
  reached(b, i, ends) {
    const home = this.home(b)
    if (!home || home.lane >= i) return true
    const end = this.held?.[home.lane] || ends[home.lane],
      outer = b.inside.note
    if (end.n !== home.n) return end.n > home.n
    return end.l > 0 && this.lanes[home.lane].m.posAt(outer, outer.seg[end.l].from) > b.inside.at
  }

  /** מה שמגיע לעמוד באזור i: הביאורים עד need שהציון שלהם מצויר. @returns {{ lane: any, need: number, view: any }} */
  due(i, base, need, ends) {
    const lane = base.view || this.lanes[i]
    if (!this.has[i] || base.n >= need) return { lane, need, view: base.view }
    const all = lane.notes.slice(base.n, need),
      here = all.filter((b, k) => (!k && base.l > 0) || this.reached(b, i, ends))
    if (here.length === all.length) return { lane, need, view: base.view }
    const now = new Set(here),
      notes = [...lane.notes.slice(0, base.n), ...here, ...all.filter(b => !now.has(b)), ...lane.notes.slice(need)],
      moved = notes.some((b, k) => k >= base.n && k < need && b !== lane.notes[k]),
      view = moved ? makeView(this.lanes[i], notes, Math.max(need, base.view?.upto || 0)) : base.view
    return { lane: view || lane, need: base.n + here.length, view }
  }

  /** המצב מעימוד קודם, עם הביאורים שיש עכשיו אחרי החלק שהסדר שלו שונה */
  renew(at) {
    at.lanes.forEach((p, i) => {
      if (!p.view) return
      const { notes, upto } = p.view
      p.view = makeView(this.lanes[i], [...notes.slice(0, upto), ...this.lanes[i].notes.slice(upto)], upto)
    })
  }
}
