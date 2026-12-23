// מילוי אזור של ביאורים: יחידות (שורות) בטורים שווים ככל האפשר. השורות נשברות בזמן החלוקה לעמודים: ברצף סוף
// העמוד הקודם קובע איפה מתחילה השורה הראשונה, ובמשנה ברורה אותו ביאור ממשיך ברוחב אחר
import { secondIndent } from './shape.js'

const FIT = 0.05,
  EPS = 1 / 64

/** הביאורים של אזור כזרם של שורות ברוחב נתון. מיקום: ביאור וקטע בתוכו */
export class Stream {
  /** @param {any[]} notes הביאורים של האזור; chain – מספר הרצף, או null לביאור בשורה חדשה
   * @param {import('./measure.js').Measure} measure @param {number} [width] */
  constructor(notes, measure, width = measure.width) {
    this.notes = notes
    this.measure = measure
    this.width = width
    this.starts = new Map()
  }

  /** השורה ה־i ממה שמתחיל בביאור n, קטע s */
  line(n, s, i) {
    const key = n + ':' + s
    let lines = this.starts.get(key)
    if (!lines) this.starts.set(key, (lines = []))
    while (lines.length <= i) {
      const at = lines.length ? lines.at(-1).end : { n, l: s }
      lines.push(this.notes[n].chain == null ? this.plain(at.n, at.l) : this.fill(at.n, at.l))
    }
    return lines[i]
  }

  // שורה של ביאור שעומד בפני עצמו
  plain(n, s) {
    const b = this.notes[n],
      line = b.solid
        ? { ...b.lines[0], next: 0 }
        : this.measure.sized(b, this.measure.lineFrom(b, s, this.width, s ? this.indentAt(b, s) : 0)),
      closes = b.solid || line.next === b.seg.length
    // הזחת שורה שנייה: נשמרת לפי הקטע שפותח אותה, כי היא יכולה להיות ברוחב אחר
    if (!s && b.shape?.second && !b.solid) {
      b.second ||= new Map()
      if (!b.second.has(line.next)) b.second.set(line.next, new Map())
      b.second.get(line.next).set(this.width, secondIndent(this.measure, b, line, this.width))
    }
    return Object.assign(line, { block: b, opens: !s, closes, end: closes ? { n: n + 1, l: 0 } : { n, l: line.next } })
  }

  indentAt(b, s) {
    const at = b.second?.get(s)
    return at ? (at.get(this.width) ?? [...at.values()][0]) : 0
  }

  // שורה אחת ברצף, מלאה ככל האפשר: ביאור שנגמר – הבא אחריו ממשיך בה
  fill(n, s) {
    const { notes } = this,
      room = this.width + EPS,
      chain = notes[n].chain,
      parts = []
    let x = 0,
      gap = 0,
      any = false
    for (;;) {
      const b = notes[n],
        from = s
      let hard = false,
        full = false
      for (; s < b.seg.length && !hard; s++) {
        const g = b.seg[s]
        if (any && (g.fresh || x + gap + g.w > room)) {
          full = true
          break
        }
        x += gap + g.w
        gap = x ? g.sp : 0
        any = true
        hard = g.hard
      }
      const done = s === b.seg.length
      if (s > from || (done && !b.seg.length))
        parts.push({
          block: b,
          n,
          a: b.seg[from]?.from ?? 0,
          z: b.seg[s - 1]?.to ?? 0,
          from: from ? this.measure.posAt(b, b.seg[from].from) : 0,
          to: done ? b.size : this.measure.posAt(b, b.seg[s].from)
        })
      const more = done && notes[n + 1]?.chain === chain
      if (done) {
        n++
        s = 0
      }
      // סוף הרצף ומעבר שורה ידני – השורה לא נמתחת
      if (full || hard || !more) return this.sized({ parts, end: { n, l: s }, last: !full })
      gap ||= notes[n].style.space
    }
  }
  sized(line) {
    return Object.assign(line, this.measure.lineOf(line.parts))
  }

  /** השורה כשהרצף בעמוד נגמר לפני הביאור need */
  until(line, need) {
    if (line.end.n < need || (line.end.n === need && !line.end.l && line.last)) return line
    const parts = line.parts.filter(p => p.n < need)
    line.short ||= new Map()
    if (!line.short.has(need)) line.short.set(need, this.sized({ parts, end: { n: need, l: 0 }, last: true }))
    return line.short.get(need)
  }

  /** מה שנשאר מהביאור n החל מקטע s נכנס בשורה אחת */
  oneLeft(n, s) {
    let w = 0,
      gap = 0
    for (const g of this.notes[n].seg.slice(s)) {
      if ((w += gap + g.w) > this.width) return false
      gap = g.sp
    }
    return true
  }
}

/** השורות שמהמקום at ועד הביאור need, עד סכום גבהים most. top – מפריד של מערכת, שמוצג גם בראש כל טור
 * @param {any} lane @param {{ n: number, l: number }} at @param {number} need @param {number} most
 * @param {boolean} [joined] המשך של אותו ביאור מאותו עמוד – בלי מפריד בראשו */
export function unitsOf(lane, at, need, most, joined = false) {
  const { notes, stream } = lane,
    units = [],
    rule = n => lane.rules?.get(notes[n].sys)?.h || 0
  let { n, l } = at,
    sum = 0
  const add = (line, first, end, shown) => {
    const top = rule(first),
      fresh = units.length ? notes[units.at(-1).first].sys !== notes[first].sys : !joined,
      own = line.block ? (line.opens ? line.block.top : 0) + (line.closes ? line.block.bottom : 0) : 0
    units.push({
      line,
      first,
      end,
      shown,
      top: fresh || !units.length ? 0 : top,
      h: line.h + own + (fresh ? top : 0),
      ruled: fresh && top > 0
    })
    sum += units.at(-1).h
  }
  while (n < need && sum <= most) {
    const start = { n, l },
      chain = notes[n].chain
    let partial = -1,
      shown = 0 // כמה שורות של הביאור שנמשך כבר בעמוד
    for (let i = 0; n < need && (chain == null ? n === start.n : notes[n].chain === chain) && sum <= most; i++) {
      let line = stream.line(start.n, start.l, i)
      if (chain != null) line = stream.until(line, need)
      const first = n
      ;({ n, l } = line.end)
      if (l) {
        shown = partial === n ? shown + 1 : 1
        partial = n
      }
      add(line, first, line.end, shown)
    }
  }
  return { units, sum }
}

/** ממלא את האזור מ־at ועד הביאור need, בגובה room. null – לא נכנסת אף שורה
 * @returns {{ cols: any[][], h: number, end: { n: number, l: number }, shown: number, units: any[] } | null} */
export function fillArea(lane, at, need, room, joined = false) {
  const { units, sum } = unitsOf(lane, at, need, room * lane.cols + 200, joined)
  if (!units.length || units[0].h > room + FIT) return null
  let got = level(units, lane.cols, room, sum)
  // לא משאירים להמשך שורה בודדת של ביאור
  const last = units[got.count - 1]
  if (last.end.l && last.shown > 2 && lane.stream.oneLeft(last.end.n, last.end.l)) {
    const fewer = units.slice(0, got.count - 1)
    got = level(
      fewer,
      lane.cols,
      room,
      fewer.reduce((a, u) => a + u.h, 0)
    )
  }
  const used = units.slice(0, got.count)
  return { ...asArea(used, lane), cols: got.cols.map(col => pieces(col, lane)), h: got.h }
}
/** טור אחד מיחידות שכבר נבחרו */
export function asArea(units, lane) {
  const { end, shown } = units.at(-1)
  return { cols: [pieces(units, lane)], h: units.reduce((a, u) => a + u.h, 0), end, shown, units }
}

// הגובה הקטן ביותר שבו הכל נכנס, ולא יותר מ־room
function level(units, cols, room, sum) {
  let height = Math.min(room, Math.max(sum / cols, ...units.map(u => u.h))),
    got = pack(units, cols, height)
  while (got.count < units.length && height < room - FIT) {
    height = Math.min(room, got.next)
    got = pack(units, cols, height)
  }
  return got
}

// מילוי טורים בגובה נתון; next – הגובה הקטן ביותר שישנה משהו
function pack(units, count, height) {
  const cols = []
  let k = 0,
    h = 0,
    next = Infinity
  for (let c = 0; c < count && k < units.length; c++) {
    const col = []
    let y = units[k].top
    while (k < units.length && y + units[k].h <= height + FIT) {
      y += units[k].h
      col.push(units[k++])
    }
    if (k < units.length) next = Math.min(next, y + units[k].h)
    h = Math.max(h, y)
    cols.push(col)
  }
  return { cols, count: k, h, next }
}

// שורות רצופות של אותו ביאור – קטע אחד
function pieces(units, lane) {
  const out = []
  units.forEach((u, i) => {
    if (u.ruled || (!i && u.top)) out.push({ rule: lane.rules.get(lane.notes[u.first].sys).el })
    const { block } = u.line
    if (!block) return out.push({ line: u.line })
    const p = out.at(-1)
    if (p?.block === block) p.lines.push(u.line)
    else out.push({ block, lines: [u.line] })
  })
  return out
}
