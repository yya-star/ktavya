// הערה שהציון שלה בתוך פירוש צד (שולחן ערוך וגמרא): שייכת לעמוד שבו נמצא הציון שלה, ולא לעמוד שבו הפירוש מתחיל.
// פירוש ארוך נמשך כמה עמודים, ובלי זה כל ההערות שלו היו נדרשות בעמוד הראשון והעמוד היה נשאר ריק
import { FootLayout } from './footlayout.js'
import { Stream, px } from './stream.js'
import { fillOpts } from './pagefill.js'

const SIDES = ['right', 'left']
const TWO_LINES = 24 // פיקסלים: פחות מזה לא שווה ניסיון נוסף

export class InnerNotes extends FootLayout {
  /** נקרא אחרי שהמסלולים מוכנים */
  startInner() {
    this.natural = this.laneRecs.bottom
    this.inner = fillOpts.fill && this.natural.some(r => SIDES.includes(r.outer?.lane))
    if (this.inner) this.sideAt = new Map(SIDES.flatMap(l => this.laneRecs[l].map((r, i) => [r, i])))
  }

  // הציון של ההערה כבר מצויר, לפי המקום שאליו הגיע הפירוש
  reached(rec, S) {
    const { outer } = rec
    if (!SIDES.includes(outer?.lane)) return true
    const s = S[outer.lane],
      i = this.sideAt.get(outer)
    return s.i > i || (s.i === i && outer.ends[s.k] > rec.at)
  }

  // הזרם התחתון של העמוד: קודם מה שהציון שלו כאן, ומה שהציון שלו בהמשך נשאר לעמודים הבאים
  bottomStream(S, stop) {
    const base = this.lanes.bottom,
      all = base.records,
      due = all.slice(base.i, stop),
      here = due.filter((r, j) => (!j && base.k > 0) || this.reached(r, S))
    const st = base.fork()
    if (here.length < due.length) {
      const now = new Set(here)
      st.records = [...all.slice(0, base.i), ...here, ...due.filter(r => !now.has(r)), ...all.slice(stop)]
    }
    st.stop = base.i + here.length
    return st
  }

  // ההערות שבתחתית וההמשך של פירושי הצד תלויים זה בזה: המשך ארוך יותר מביא עוד ציונים, והם תופסים מהמקום שלו.
  // המקום נקבע לפי ההערות של ההמשך הארוך ביותר, ולכן מה שמצויר בסוף תמיד נכנס
  placeInner(S, need, led) {
    const { g, colTop, body, notes } = this,
      stop = need.bottom,
      from = this.vTail,
      kept = body.childElementCount,
      start = SIDES.map(l => [S[l], S[l].i, S[l].k])
    let low = [],
      sides = []
    const putNotes = () => {
      const st = this.bottomStream(S, stop)
      S.bottom = st
      need.bottom = st.stop
      low = []
      notes.replaceChildren()
      if (st.pending) {
        const gap = kept || body.childElementCount ? this.notesGap : 0,
          limit = colTop + g.ch - from - gap,
          none = () => new Stream([])
        notes.style.marginTop = px(gap)
        if (limit >= 12) this.placeNotes(notes, { right: none(), left: none(), bottom: st }, limit, low)
      }
      return notes.children.length ? notes.getBoundingClientRect().height + this.notesGap : 0
    }
    const putSides = used => {
      for (const [s, i, k] of start) Object.assign(s, { i, k })
      while (body.childElementCount > kept) body.lastElementChild.remove()
      this.vTail = from
      sides = []
      this.sidesBelow(S, g.ch - used, sides)
    }
    const first = putNotes()
    if (SIDES.some(l => S[l].pending)) {
      putSides(first)
      const most = putNotes()
      if (most > first) {
        putSides(most)
        const used = putNotes()
        if (most - used > TWO_LINES) {
          putSides(used)
          if (putNotes() > used) {
            putSides(most)
            putNotes()
          }
        }
      }
    }
    led.push(...low, ...sides)
  }

  commitLanes(S) {
    super.commitLanes(S)
    if (S.bottom && S.bottom.records !== this.laneRecs.bottom) this.setBottom(S.bottom.records)
  }
  setBottom(records) {
    this.laneRecs.bottom = this.lanes.bottom.records = records
    this.lanes.bottom.stop = records.length
  }

  // עימוד חוזר מאמצע החיבור: גם הסדר של ההערות שעוד לא הגיע תורן
  snapshot() {
    const snap = super.snapshot(),
      now = this.laneRecs.bottom,
      { i } = this.lanes.bottom
    let z = now.length
    while (z > i && now[z - 1] === this.natural[z - 1]) z--
    if (z > i) snap.order = now.slice(i, z).map(r => r.key)
    return snap
  }
  restore(from) {
    super.restore(from)
    const { order, lanes } = from.snap
    if (!order) return
    const end = lanes.bottom[0] + order.length,
      head = this.natural.slice(0, end),
      byKey = new Map(head.map(r => [r.key, r])),
      later = order.map(k => byKey.get(k)).filter(Boolean),
      set = new Set(later)
    this.setBottom([...head.filter(r => !set.has(r)), ...later, ...this.natural.slice(end)])
  }
}
