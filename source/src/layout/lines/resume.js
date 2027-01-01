// עימוד חוזר: מה מהעמודים הקודמים נשאר נכון. כל עמוד רשום עם המצב שבו התחיל ועם הבלוק הרחוק ביותר שנבדק בשבילו (seen).
// עמודים שכל מה שנבדק בשבילם לא השתנה – נשארים. אחרי השינוי, כשעמוד חדש מתחיל באותו מצב שבו התחיל עמוד קודם ומשם
// והלאה הכל אותו דבר – שאר העמודים נלקחים מהעימוד הקודם
const wholeOf = it => it?.whole || it
// פסקה ששורה שלה נחתכה בסוף עמוד (partline.js) היא אותה פסקה
const same = (a, b) =>
  wholeOf(a) === wholeOf(b) || !!(a?.brk && b?.brk && a.parity === b.parity && !a.section === !b.section)
const copy = at => ({ b: at.b, l: at.l, lanes: at.lanes.map(p => ({ ...p })), floats: at.floats })

// השורות מ־l והלאה אותן שורות, גם אם אחת הפסקאות נחתכה מחדש
const sameLines = (a, b, l) =>
  a === b ||
  (a.lines.length === b.lines.length &&
    a.lines.every((x, i) => i < l || (x.from === b.lines[i].from && x.to === b.lines[i].to)))

/** @typedef {{ at: any, item: any, parity: string | null, section: boolean, seen: number, data: any }} Entry item – הפסקה
 * שהעמוד ממשיך באמצעה, עם החיתוכים שהיו בה עד אליו: פסקה ארוכה יכולה להיחתך שוב בעמוד הבא */

const openItem = ({ items, at }) => (at.l || items[at.b]?.whole ? items[at.b] : null)

export const entry = flow => ({
  ...{ at: copy(flow.at), item: openItem(flow) },
  ...{ parity: flow.parity, section: flow.section, seen: 0, data: null }
})

export class Resume {
  /** @param {{ items: any[], notes: any[][], log: Entry[] }} last העימוד הקודם @param {any[]} items @param {any[]} lanes */
  constructor(last, items, lanes) {
    Object.assign(this, { last, items, lanes })
    const a = last.items,
      most = Math.min(a.length, items.length)
    let head = 0,
      tail = 0
    while (head < most && same(a[head], items[head])) head++
    while (tail < most && same(a[a.length - 1 - tail], items[items.length - 1 - tail])) tail++
    this.same = head === a.length && head === items.length
    // הבלוק הראשון שממנו והלאה הכל זהה, וכמה זזו הבלוקים והביאורים שאחריו
    this.from = items.length - tail
    this.db = items.length - a.length
    this.dn = lanes.map((l, i) => l.notes.length - last.notes[i].length)
    // כמה עמודים מהתחלה לא תלויים בשינוי
    this.kept = this.same
      ? last.log.length
      : Math.max(
          0,
          last.log.findIndex(e => e.seen >= head)
        )
    this.starts = null
  }

  /** מתחיל את החלוקה מהעמוד הראשון שיכול להשתנות */
  start(flow) {
    const { log } = this.last
    flow.log = log.slice(0, this.kept)
    const next = log[this.kept]
    if (next) {
      Object.assign(flow, { at: copy(next.at), parity: next.parity, section: next.section })
      flow.inner.renew(flow.at)
      this.recut(flow, 0, next.at.b)
      if (next.item) flow.items[next.at.b] = next.item
    } else if (this.same && log.length) {
      flow.finished = true
      this.recut(flow, 0)
    }
    return this.kept
  }

  // בעמודים שנלקחים מהעימוד הקודם הפסקאות נשארות חתוכות כמו שם: המקומות שבהם העמודים מתחילים נספרים לפי השורות האלה
  recut(flow, from, to = this.last.items.length, shift = 0) {
    for (let b = from; b < to; b++) {
      const it = this.last.items[b]
      if (it.whole) flow.items[b + shift] = it
    }
  }

  /** שאר העמודים של העימוד הקודם, אם העמוד הבא מתחיל באותו מצב כמו אחד מהם. from – המקום שלהם שם */
  meet(flow) {
    const { at } = flow,
      { last, items, db } = this
    if (this.same || at.b < this.from || at.b >= items.length) return null
    if (!this.starts) {
      this.starts = new Map()
      last.log.forEach((e, i) => {
        const key = e.at.b + ':' + e.at.l
        this.starts.set(key, [...(this.starts.get(key) || []), i])
      })
    }
    const from = this.starts.get(at.b - db + ':' + at.l)?.find(i => this.equal(flow, last.log[i], i))
    if (from == null) return null
    this.recut(flow, at.b - db, undefined, db)
    const moved = last.log.slice(from).map(e => ({
      ...e,
      seen: e.seen + db,
      at: {
        ...e.at,
        b: e.at.b + db,
        lanes: e.at.lanes.map((p, i) => ({ n: p.n + this.dn[i], l: p.l, need: p.need + this.dn[i] }))
      }
    }))
    return { from, log: moved }
  }

  equal(flow, e, index) {
    const { at } = flow,
      { last, items, lanes, db, dn } = this
    if (flow.parity !== e.parity || flow.section !== e.section) return false
    if (at.floats.length !== e.at.floats.length || at.floats.some((f, i) => f !== e.at.floats[i])) return false
    // הבלוק שלפני העמוד קובע אם מותר לחתוך אחרי השורות הראשונות
    if (before(items, at.b) !== before(last.items, at.b - db)) return false
    const open = openItem(flow)
    if ((open || e.item) && !(open && e.item && sameLines(open, e.item, at.l))) return false
    for (let i = 0; i < lanes.length; i++) {
      const p = at.lanes[i],
        q = e.at.lanes[i]
      // סדר שנקבע לפי העמודים הקודמים (inner.js)
      if (p.view || q.view) return false
      if (p.n - dn[i] !== q.n || p.l !== q.l || p.need - dn[i] !== q.need) return false
      for (let k = p.n; k < p.need; k++) if (lanes[i].notes[k] !== last.notes[i][k - dn[i]]) return false
    }
    // עמוד ימני שנעשה שמאלי: כותרות הצד עוברות צד, ופרק שמתחיל בעמוד אי־זוגי זז
    if ((flow.log.length - index) % 2 === 0) return true
    return !lanes.some(l => l.side && l.notes.length) && !items.slice(at.b).some(x => x.brk && x.parity)
  }
}

function before(items, b) {
  while (items[--b]?.float);
  return items[b]?.brk ? null : wholeOf(items[b])
}
