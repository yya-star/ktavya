// מילוי אזור של ביאורים: יחידות (שורות) בטורים שווים ככל האפשר. השורות נשברות בזמן החלוקה לעמודים: ברצף סוף
// העמוד הקודם קובע איפה מתחילה השורה הראשונה, ובמשנה ברורה אותו ביאור ממשיך ברוחב אחר
import { secondIndent } from './shape.js'
import { shrinkRoom, spaceAfter, spaceChange, UNSURE } from './measure.js'

// כשהטורים לא נגמרים יחד: הרווחים בין המילים לעומת הרגיל, מהשינוי הקטן לגדול. שורה אחת פחות או יותר סוגרת את ההפרש
export const SCALES = [0.97, 1.04, 0.94, 1.08, 0.91, 1.12, 0.88, 1.16, 0.86, 1.2, 1.25]
// אחרי לחיצה על "יישור טורים" (ui/pages/colalign.js): במדור של שורות אחדות אין די רווחים לשינוי קטן, ולכן מותר גדול יותר
export const FAR = [0.83, 1.32, 0.8, 1.4, 1.5, 1.6]

const FIT = 0.05,
  EPS = 1 / 64,
  LINE_PART = 0.08, // כמה מותר לרווח בין השורות כדי שהטורים ייגמרו באותו קו: חלק מגובה השורה
  LINE_MAX = 1.8, // ולכל היותר בפיקסלים
  LONGEST = 2, // כמה רצפים מנסים לבד
  FAR_LONGEST = 6,
  // הרווח שמותר להוסיף לפני ביאור שמתחיל בטור הקצר, בגובהי שורה: תמיד, ואחרי לחיצה
  NOTE_PART = 0.5,
  NOTE_PART_MORE = 1.4, // שורה, והמרווח הקבוע שבין הביאורים
  // ואם גם זה לא מספיק – יותר רווח בין השורות
  WIDER = { part: 0.14, most: 2.6 },
  SAME = 0.6, // פיקסלים: הפרש שלא נראה
  SHORT_OF = 2 // כמה פיקסלים מותר שיחסרו ליישור כשאין להם מקום בעמוד

/** הביאורים של אזור כזרם של שורות ברוחב נתון. מיקום: ביאור וקטע בתוכו */
export class Stream {
  /** @param {any[]} notes הביאורים של האזור; chain – מספר הרצף, או null לביאור בשורה חדשה
   * @param {import('./measure.js').Measure} measure @param {number} [width] @param {number} [scale] הרווחים בין המילים */
  constructor(notes, measure, width = measure.width, scale = 1, only = null) {
    this.notes = notes
    this.measure = measure
    this.width = width
    this.scale = scale
    this.only = only // רק ברצף (או בביאור) הזה; null – בכולם
    this.starts = new Map()
    this.others = new Map()
  }

  /** אותו זרם ברווחים אחרים בין המילים */
  scaled(only = null, scales = SCALES) {
    const key = only + (scales === SCALES ? '' : '+')
    if (!this.others.has(key))
      this.others.set(
        key,
        scales.map(k => new Stream(this.notes, this.measure, this.width, k, only))
      )
    return this.others.get(key)
  }
  /** הרצף של ביאור n; ביאור בשורה חדשה הוא רצף לעצמו */
  runOf(n) {
    return this.notes[n].chain ?? 'n' + n
  }
  scaleAt(n) {
    return this.only == null || this.only === this.runOf(n) ? this.scale : 1
  }

  /** השורה ה־i ממה שמתחיל בביאור n, קטע s */
  line(n, s, i) {
    const key = n + ':' + s
    let lines = this.starts.get(key)
    if (!lines) this.starts.set(key, (lines = []))
    while (lines.length <= i) {
      const at = lines.length ? lines.at(-1).end : { n, l: s }
      lines.push(this.notes[n].chain == null ? this.plain(at.n, at.l, lines.at(-1)) : this.fill(at.n, at.l))
    }
    return lines[i]
  }

  // שורה של ביאור שעומד בפני עצמו. prev – השורה שלפניה, כשהיא ידועה: רק השורה השנייה מוזחת
  plain(n, s, prev) {
    const b = this.notes[n],
      line = b.solid
        ? { ...b.lines[0], next: 0 }
        : this.measure.sized(
            b,
            this.measure.lineFrom(
              b,
              s,
              this.width,
              s && (!prev || prev.opens) ? this.indentAt(b, s) : 0,
              0,
              this.scaleAt(n)
            )
          ),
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
      scale = this.scaleAt(n),
      parts = []
    let x = 0,
      gap = 0,
      gaps = 0,
      least = Infinity, // הרווח הצר ביותר בשורה
      fixed = !this.measure.shrink || scale !== 1,
      space = 0,
      loose = true,
      any = false
    for (;;) {
      const b = notes[n],
        from = s
      let hard = false,
        full = false
      for (; s < b.seg.length && !hard; s++) {
        const g = b.seg[s]
        fixed ||= g.fixed
        const over = x + gap + g.w + g.hyphen - room
        if (any && (g.fresh || over > 0)) {
          const save =
            fixed || g.fresh
              ? 0
              : shrinkRoom(gap ? gaps + 1 : gaps, Math.min(least, gap || Infinity, g.innerSpace ?? Infinity))
          if (over > save || g.fresh || UNSURE.test(textOf(parts) + b.text.slice(b.seg[from].from, g.to))) {
            full = true
            break
          }
        }
        if (gap) {
          gaps++
          least = Math.min(least, gap)
        }
        least = Math.min(least, g.innerSpace ?? Infinity)
        x += gap + g.w
        gap = x ? spaceAfter(g, b.seg[s + 1], scale) : 0
        space ||= g.sp
        loose &&= !g.fixed && g.innerSpace == null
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
          squeeze: gaps && x > room ? (x - room) / gaps : 0, // כמה להוריד מכל רווח בשורה שנגמרת כאן
          from: from ? this.measure.posAt(b, b.seg[from].from) : 0,
          to: done ? b.size : this.measure.posAt(b, b.seg[s].from)
        })
      const more = done && notes[n + 1]?.chain === chain
      if (done) {
        n++
        s = 0
      }
      // סוף הרצף ומעבר שורה ידני – השורה לא נמתחת, ובמדור ששורותיו האחרונות במרכז – גם היא במרכז
      if (full || hard || !more)
        return this.sized({ parts, end: { n, l: s }, last: !full, center: !full && b.centerEnd, space, loose, scale })
      gap ||= notes[n].style.space * scale
    }
  }
  sized(line) {
    const squeeze =
      line.scale === 1 ? line.parts.at(-1)?.squeeze || 0 : spaceChange(line.space, line.scale, line.last && line.loose)
    return Object.assign(line, { squeeze }, this.measure.lineOf(line.parts))
  }

  /** השורה כשהרצף בעמוד נגמר לפני הביאור need */
  until(line, need) {
    if (line.end.n < need || (line.end.n === need && !line.end.l && line.last)) return line
    const parts = line.parts.filter(p => p.n < need)
    line.short ||= new Map()
    if (!line.short.has(need))
      line.short.set(
        need,
        this.sized({
          ...{ parts, end: { n: need, l: 0 }, last: true, center: parts.at(-1)?.block.centerEnd },
          ...{ space: line.space, loose: line.loose, scale: line.scale }
        })
      )
    return line.short.get(need)
  }

  /** מה שנשאר מהביאור n החל מקטע s נכנס בשורה אחת */
  oneLeft(n, s) {
    const b = this.notes[n],
      rest = b.seg.slice(s),
      spaces = rest.slice(0, -1).flatMap(g => g.sp || []),
      over = rest.reduce((a, g) => a + g.w, 0) + spaces.reduce((a, w) => a + w * this.scaleAt(n), 0) - this.width
    if (over <= 0) return true
    if (
      !this.measure.shrink ||
      this.scaleAt(n) !== 1 ||
      rest.some(g => g.fixed) ||
      (b.chain == null && b.style.align !== 'justify')
    )
      return false
    const least = Math.min(...spaces, ...rest.map(g => g.innerSpace ?? Infinity))
    return over <= shrinkRoom(spaces.length, least) && !UNSURE.test(b.text.slice(rest[0].from))
  }
}

const textOf = parts => parts.map(p => p.block.text.slice(p.a, p.z)).join('')

/** השורות שמהמקום at ועד הביאור need, עד סכום גבהים most. top – מפריד של מערכת, שמוצג גם בראש כל טור; lead – המרווח
 * מהביאור הקודם (lane.noteGap), שלא מוצג בראש טור
 * @param {any} lane @param {{ n: number, l: number }} at @param {number} need @param {number} most
 * @param {boolean} [joined] המשך של אותו ביאור מאותו עמוד – בלי מפריד בראשו */
export function unitsOf(lane, at, need, most, joined = false) {
  const { notes, stream } = lane,
    units = [],
    rule = n => lane.rules?.get(notes[n].sys)?.h || 0
  let { n, l } = at,
    sum = 0
  const add = (line, first, end, shown, starts) => {
    const top = rule(first),
      fresh = units.length ? notes[units.at(-1).first].sys !== notes[first].sys : !joined,
      own = line.block ? (line.opens ? line.block.top : 0) + (line.closes ? line.block.bottom : 0) : 0,
      ruled = fresh && top > 0,
      lead = starts && !ruled && (units.length || joined) ? (notes[first].gap ?? lane.noteGap) || 0 : 0
    units.push({
      line,
      first,
      end,
      shown,
      top: fresh || !units.length ? 0 : top,
      lead,
      h: line.h + own + lead + (fresh ? top : 0),
      ruled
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
      add(line, first, line.end, shown, !i && !start.l)
    }
  }
  return { units, sum }
}

/** מראש הטור עד קו הבסיס של השורה האחרונה */
export const depth = units =>
  units.reduce((a, u, i) => a + (i + 1 < units.length ? u.h : u.h - u.line.h + u.line.base), 0)

/** תוספת בין השורות, כדי שהטורים ייגמרו באותו קו בסיס. הפרש גדול מדי נשאר כמו שהוא
 * @param {any[][]} cols השורות של כל טור @param {number} room @param {number[]} [extra] כמה להוסיף לעומק של כל טור
 * @param {number[]} [lead] מה שמעל השורה הראשונה של כל טור @param {{ part: number, most: number }} [limit] הרווח הגדול ביותר
 * @returns {{ spread: number[], h: number }} */
export function evenEnds(cols, room, extra = [], lead = [], limit = { part: LINE_PART, most: LINE_MAX }) {
  const heights = cols.map((list, i) => list.reduce((a, u) => a + u.h, lead[i] || 0)),
    depths = cols.map((list, i) => depth(list) + (lead[i] || 0) + (extra[i] || 0)),
    target = Math.max(...depths)
  const spread = cols.map((list, i) => {
    const gaps = list.length - 1,
      off = target - depths[i],
      // מתחת לקו הבסיס השורה האחרונה של הקצר יכולה לרדת יותר משל הארוך, וזה לא תמיד נכנס לעמוד
      over = Math.max(0, heights[i] + off - room),
      each = gaps && over < SHORT_OF ? (off - over) / gaps : 0
    return each > FIT / 10 && each <= Math.min(limit.most, limit.part * Math.min(...list.map(u => u.line.h))) ? each : 0
  })
  return { spread, h: Math.max(...heights.map((h, i) => h + spread[i] * (cols[i].length - 1))) }
}

/** ממלא את האזור מ־at ועד הביאור need, בגובה room. null – לא נכנסת אף שורה
 * even – הטורים נגמרים באותו קו: רווח בין השורות, רווחים אחרים בין המילים, ורק אז רווח גדול יותר בין השורות או לפני
 * הביאורים. 'more' – גם בשינוי גדול יותר
 * @returns {{ cols: any[][], h: number, end: { n: number, l: number }, shown: number, units: any[], spread?: number[] } | null} */
export function fillArea(lane, at, need, room, joined = false, even = false) {
  const got = fillOnce(lane, at, need, room, joined)
  if (!got) return null
  const { area, cols } = got
  if (!even || cols.length < 2 || cols.some(col => !col.length)) return area
  const own = evened(got, room)
  if (own.off <= SAME) return own.area
  const reached = (a, b) => a.n > b.n || (a.n === b.n && a.l >= b.l)
  const attempt = (only, scales = SCALES) => {
    for (const stream of lane.stream.scaled(only, scales)) {
      const other = fillOnce({ ...lane, stream }, at, need, room, joined)
      // לא פחות טקסט בעמוד
      if (!other || other.cols.length < 2 || !reached(other.area.end, area.end)) continue
      const now = evened(other, room)
      if (now.off <= SAME) return now.area
    }
    return null
  }
  const all = attempt(null)
  if (all) return all
  // בכמה רצפים השינוי יכול להתקזז ביניהם, ולכן מנסים גם כל אחד מהארוכים לבדו
  const runs = new Map()
  for (const { first } of area.units) {
    const run = lane.stream.runOf(first)
    runs.set(run, (runs.get(run) || 0) + 1)
  }
  const longest = [...runs].sort((x, y) => y[1] - x[1]).map(x => x[0])
  if (runs.size > 1)
    for (const run of longest.slice(0, LONGEST)) {
      const one = attempt(run)
      if (one) return one
    }
  // ביאור שממשיך בעמוד הבא: שורה אחת פחות כאן
  if (area.end.l > 1)
    for (let less = 1; less < cols.length && less < area.units.length; less++) {
      const units = area.units.slice(0, -less),
        { end } = units.at(-1)
      if (!end.l || end.n !== area.end.n) break
      const fewer = levelled(units, lane, room),
        now = fewer.cols.length === cols.length && evened(fewer, room)
      if (now && now.off <= SAME) return now.area
    }
  const wide = evened(got, room, WIDER)
  if (wide.off <= SAME) return wide.area
  const apart = spaced(got, lane, room, NOTE_PART)
  if (apart) return apart
  if (even !== 'more') return own.area
  for (const run of longest.slice(0, FAR_LONGEST)) {
    const one = (longest.indexOf(run) >= LONGEST && attempt(run)) || attempt(run, FAR)
    if (one) return one
  }
  // ואם בטור הקצר לא מתחיל ביאור – השורה החסרה עוברת לטור הראשון, ואולי בו יש
  const moved = cols.length === 2 && cols[0].length > 1 && [cols[0].slice(0, -1), [cols[0].at(-1), ...cols[1]]]
  return (
    spaced(got, lane, room, NOTE_PART_MORE) ||
    (moved && spaced({ area, cols: moved }, lane, room, NOTE_PART_MORE)) ||
    own.area
  )
}
// מה שחסר בטור הקצר מתחלק לפני הביאורים שמתחילים בו; null – אין כאלה, או שהרווח גדול מ־part
function spaced({ area, cols }, lane, room, part) {
  const depths = cols.map((col, c) => depth(col) + (col[0]?.top || 0) - (c ? col[0]?.lead || 0 : 0)),
    target = Math.max(...depths)
  let fits = true
  const now = cols.map((col, c) => {
    const missing = target - depths[c]
    if (missing <= SAME) return col
    const starts = col.filter((u, i) => i && u.line.block && u.line.opens),
      each = missing / starts.length
    fits &&= starts.length > 0 && each <= part * Math.min(...starts.map(u => u.line.h)) + FIT
    return col.map(u => (starts.includes(u) ? { ...u, lead: u.lead + each, h: u.h + each } : u))
  })
  const h = Math.max(...now.map(col => col.reduce((a, u) => a + u.h, 0)))
  return fits && h <= room + FIT ? { ...area, cols: now.map((col, c) => pieces(col, lane, c > 0)), h } : null
}
// off – בכמה הטורים עדיין לא נגמרים יחד
function evened({ area, cols }, room, limit) {
  const lead = cols.map((col, c) => (col[0]?.top || 0) - (c ? col[0]?.lead || 0 : 0)),
    { spread, h } = evenEnds(cols, room, [], lead, limit),
    ends = cols.map((col, c) => (col.length ? depth(col) + lead[c] + spread[c] * (col.length - 1) : 0))
  return { area: { ...area, spread, h }, off: Math.max(...ends) - Math.min(...ends) }
}
function fillOnce(lane, at, need, room, joined) {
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
  return divided(got, units, lane)
}
const divided = ({ cols, count, h }, units, lane) => ({
  cols,
  area: { ...asArea(units.slice(0, count), lane), cols: cols.map((col, c) => pieces(col, lane, c > 0)), h }
})
const levelled = (units, lane, room) =>
  divided(
    level(
      units,
      lane.cols,
      room,
      units.reduce((a, u) => a + u.h, 0)
    ),
    units,
    lane
  )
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
    let y = units[k].top - (c ? units[k].lead : 0)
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

// שורות רצופות של אותו ביאור – קטע אחד. later – טור שאינו הראשון
function pieces(units, lane, later = false) {
  const out = []
  units.forEach((u, i) => {
    if (u.ruled || (!i && u.top)) out.push({ rule: lane.rules.get(lane.notes[u.first].sys).el })
    const { block } = u.line,
      lead = !i && later ? 0 : u.lead
    if (!block) return out.push({ line: u.line, lead })
    const p = out.at(-1)
    if (p?.block === block) p.lines.push(u.line)
    else out.push({ block, lines: [u.line], lead })
  })
  return out
}
