// דף גמרא ושולחן ערוך: שני פירושים בטורים משני צדי הגוף. כשפירוש נגמר הגוף מתרחב למקומו, וכשהגוף נגמר הפירושים
// ממשיכים מתחתיו לרוחב העמוד. בגמרא הם פותחים בשורות "כתר" מעל הגוף.
// רוחב השורה תלוי בגובה שלה בעמוד, ולכן הגוף נשבר לשורות בזמן מילוי העמוד, והמקום בו הוא קטע (seg) ולא שורה.
// ציון של פירוש מאריך את הטור שלו: אם שורות שכבר נשברו נמצאות עכשיו לידו – חוזרים אליהן ושוברים משם
import { Flow } from './flow.js'
import { fillArea } from './notes.js'
import { fillPair, tilted } from './pair.js'
import { stretchPage, stretchRoom } from './fill.js'
import { makeSides, colsTo, endsOf, under } from './sidecols.js'
import { hangOf } from '../../doc/hangindent.js'
import { secondAt, secondIndent } from './shape.js'
import { notSupported } from './support.js'

const FIT = 0.05,
  LOOSE_FROM = 2.5, // רווח של יותר מכך שורות – בודקים אם אפשר למלא אותו (כמו ב־flow.js)
  STAY = 4, // פירוש שגולש מתחת לגוף עד מספר השורות הזה נשאר בטור שלו
  ROOM = 5, // ובפחות מקום מזה מתחת לגוף (בשורות) אין המשך רחב
  SPREAD_MOST = 1.8, // פיקסלים בין שורות הטור, כדי שיגיע בדיוק עד ההמשך הרחב
  WIDE_LEAST = 48, // פיקסלים: המקום הקטן ביותר להמשך רחב
  BELOW_PART = 0.45, // החלק של הביאורים התחתונים, כשהם משאירים מקום לפירושים
  MISSES = 8,
  TRIES = 3,
  MARKS = 8, // כמה ציונים בודקים ב־byMarks
  MID = 100, // פסקה שנמשכת מהעמוד הקודם: השורות שלה לא נספרות מההתחלה
  CUT_LEAST = 1 / 4, // כמו ב־partline.js
  CUT_SHORT = 0.75
// שורה של פסקה שנמצאת בעמוד אחר
const ELSEWHERE = { from: 0, to: 0, h: 0, base: 0, notes: [] }

const isLtr = b => (b.el.dir || b.el.style.direction) === 'ltr'

export class Around extends Flow {
  constructor(items, lanes, C, resume) {
    super(items, lanes, C, resume)
    // הסדר נקבע מעמוד לעמוד רק בתחתית: שני הפירושים שבצדדים נשארים כמו בחיבור
    this.inner.only(2)
    for (const it of items) {
      if (it.brk || it.flat) continue
      if (it.band.cols > 1) throw notSupported('טורים בין הפירושים')
      if (it.shape?.goblet || (!it.solid && !it.seg.length)) throw notSupported('צורת פסקה בין הפירושים')
    }
    this.sides = new Map()
    this.picked = null
    this.crowded = null // שורה שמותר להציב גם כשרק הראשון מהביאורים שלה מתחיל בעמוד
    this.height = C.height // בלי התמונות שבראש העמוד ובתחתיתו
  }

  build() {
    this.sides.clear()
    this.picked = null
    const page = super.build()
    return page.blank || !this.picked ? page : Object.assign(page, { wrap: this.picked.wrap })
  }

  // עמוד של מפתח העניינים: אין בו פירושים, והוא נבנה כמו עמוד רגיל
  get flat() {
    return !this.pending() && !!this.items[this.at.b]?.flat
  }

  // ---- הטורים שבצדדים ----
  /** הכתר והטורים, כשהביאורים עד need בעמוד. body – יש בעמוד גוף */
  sidesFor(need, body) {
    const key = [need[0], need[1], body, this.height].join()
    if (!this.sides.has(key)) this.sides.set(key, makeSides(this, need, body))
    return this.sides.get(key)
  }
  near(sides, y) {
    return sides.cols.map(c => !!c && y < c.end - FIT)
  }

  // ליד אות פתיחה השורה לא מתרחבת כשהפירוש נגמר: האות עומדת ליד הפירוש. held – מה שהיה ליד השורה הקודמת
  nearAt(sides, y, held) {
    const now = this.near(sides, y)
    return held ? now.map((on, i) => on || held[i]) : now
  }

  // ---- שורה של הגוף ----
  /** השורה הבאה: st – המקום בחיבור והגובה בעמוד (מתחת לכתר) */
  step(st, sides) {
    const it = this.items[st.b],
      y = st.y + (st.open ? (st.l ? it.enter : it.top) : 0)
    return it.solid || it.rows ? this.whole(it, st, sides, y) : this.broken(it, st, sides, y)
  }
  entry(it, st, y, line, near, next, closes) {
    const bottom = y + line.h,
      // פסקה שנחתכת ליד האות הפותחת שלה: מה שמתחתיה מתחיל אחרי האות
      cap = it.cap && !closes ? Math.max(0, it.cap.h - st.py - line.h) : 0,
      need = st.need.slice(),
      { floats, later } = st
    for (const lane of line.notes) need[lane]++
    return {
      ...{ it, st, y, line, near, closes, need, b: st.b, l: st.l },
      low: bottom + Math.max(cap, it.padBottom),
      full: bottom + (closes ? it.bottom : Math.max(cap, it.padBottom)),
      next: closes
        ? { b: st.b + 1, l: 0, k: 0, py: 0, y: bottom + it.bottom, open: true, need, floats, later }
        : {
            b: st.b,
            l: next,
            k: st.k + 1,
            py: st.py + line.h,
            y: bottom,
            open: false,
            need,
            floats,
            later,
            second: st.second
          }
    }
  }
  // כותרת, טבלה או תמונה: נמדדו מראש בכל אחד מהרוחבים
  whole(it, st, sides, y) {
    const near = st.open ? this.near(sides, y) : st.near,
      n = near[0] + 2 * near[1],
      own = it.fits[n],
      top = st.y + (st.open ? (st.l ? own.enter : own.top) : 0),
      e = this.entry({ ...it, ...own }, st, top, own.lines[st.l], near, st.l + 1, st.l + 1 === own.lines.length)
    // שורה גבוהה של טבלה מתחלקת אחרת בכל רוחב, ואז אין המשך אחיד מעמוד לעמוד
    if (it.rows && n && (own.wide || own.lines.length !== it.fits[0].lines.length))
      throw notSupported('טבלה רחבה או גבוהה ליד הפירושים')
    if (!e.closes) e.next.near = near
    return e
  }
  broken(it, st, sides, y) {
    const { fig } = it,
      beside = !!fig && st.py < fig.h - FIT,
      letter = !!it.cap && st.py < it.cap.h - FIT,
      // השורות שליד תמונה נשארות ברוחב של הראשונה, כדי שהתמונה לא תעמוד עליהן
      near = (beside && !st.open && st.near) || this.nearAt(sides, y, letter && !st.open && st.held),
      // הזחה תלויה או שלילית לא נכנסת לפירוש שלידה
      [before, after] = near.some(Boolean) && it.style ? it.style.room : [0, 0],
      over = Math.max(0, -before - (st.l ? 0 : it.style?.indent || 0)),
      own = letter ? it.cap.w : over,
      start = own + (secondAt(it.shape, st.k) ? st.second || 0 : 0) + (beside && fig.atStart ? fig.w : 0),
      end = (beside && !fig.atStart ? fig.w : 0) + Math.max(0, -after)
    let line = this.line(it, st.l, near, start, end)
    const closes = line.next === it.seg.length,
      under = beside ? fig.h - st.py - line.h : 0
    // הפסקה גבוהה לפחות כמו התמונה
    if (closes && under > 0) line = { ...line, h: line.h + under }
    const tall = closes && it.cap && it.shape.hold ? it.cap.h - st.py - line.h : 0
    if (tall > 0) line = { ...line, h: line.h + tall }
    const e = this.entry(it, st, y, line, near, line.next, closes)
    if (!closes && under > FIT)
      Object.assign(e, { glued: true, low: Math.max(e.low, y + line.h + under) }).next.near = near
    if (!e.closes && letter) e.next.held = near
    if (!st.l && it.shape?.second && !e.closes)
      e.next.second = secondIndent(
        this.measure(it),
        it,
        // הרוחב כבר בלי הפירושים, ולכן גם הכניסות של השורה נמדדות מהטור
        hangOf(it.shape.second) ? { ...line, start, end } : line,
        this.C.around.cw - this.taken(near)
      )
    return e
  }
  measure(it) {
    return this.C.measureOf(it.band)
  }
  taken(near) {
    const { outer } = this.C.around
    return near[0] * outer[0] + near[1] * outer[1]
  }
  count(near) {
    return near.filter(Boolean).length
  }
  // אותה שורה באותו רוחב נשברת פעם אחת
  line(it, l, near, start, end = 0) {
    const key = [l, +near[0], +near[1], start, end].join(),
      known = (it.broken ||= new Map())
    let line = known.get(key)
    if (!line) {
      line = this.fresh(it, it, l, near, start, end)
      if (it.cap && !l) line.cap = it.cap
      known.set(key, line)
    }
    return line
  }
  fresh(it, source, l, near, start, end = 0) {
    const { cw, outer } = this.C.around,
      m = this.measure(it),
      line = m.sized(it, m.lineFrom(source, l, cw, start + near[0] * outer[0], end + near[1] * outer[1]))
    return Object.assign(line, { own: start, ownEnd: end, near })
  }

  // ---- איפה העמוד יכול להיגמר ----
  first() {
    const { at } = this,
      mid = at.l > 0
    return {
      b: at.b,
      l: at.l,
      k: mid ? MID : 0,
      py: mid ? Infinity : 0,
      y: 0,
      open: true,
      need: at.lanes.map(p => p.need),
      floats: this.floats,
      later: at.floats.slice(this.floats.length)
    }
  }
  cuts() {
    if (this.flat) return super.cuts()
    const { items } = this,
      out = []
    this.height = this.room(this.floats)
    if (this.height <= 0) return out
    let st = this.first(),
      need = st.need.slice(),
      sides = this.sidesFor(need, true),
      rows = [],
      misses = 0
    while ((this.look(st.b), st.b < items.length && !items[st.b].brk)) {
      if (items[st.b].float) {
        st = this.pass(st, rows, need, sides)
        sides = this.sidesFor(need, true)
        const cut = [0, 1].every(i => st.need[i] >= need[i]) && this.settle(rows, st.need, sides, true, st)
        if (cut) out.push(Object.assign(cut, { legal: out.at(-1)?.legal ?? true }))
        continue
      }
      const e = this.step(st, sides)
      if (sides.crownH + e.low > this.height + FIT) return out
      rows.push(e)
      const longer = [0, 1].some(i => e.need[i] > need[i])
      need = need.map((n, i) => Math.max(n, e.need[i]))
      if (longer) {
        sides = this.sidesFor(need, true)
        const i = this.misplaced(rows, sides)
        if (i >= 0) {
          st = rows[i].st
          rows = rows.slice(0, i)
          this.height = this.room(st.floats)
          sides = this.sidesFor(need, true)
          continue
        }
      }
      st = e.next
      // השורה שהציון בה עוד לא חזרה לעמוד
      if ([0, 1].some(i => e.need[i] < need[i])) continue
      const cut = this.settle(rows, e.need, sides, true)
      if (cut) {
        cut.legal = this.legalEnd(e)
        out.push(cut)
        misses = 0
      } else if (++misses > MISSES) return out
    }
    if (out.length) out.at(-1).stop = out.at(-1).b === st.b
    return out
  }
  // תמונה בראש העמוד או בתחתיתו: בעמוד הזה אם יש לה מקום ואף שורה לא משתנה בגללה, ואם לא – בעמוד הבא
  pass(st, rows, need, sides) {
    const it = this.items[st.b],
      next = { ...st, b: st.b + 1, l: 0, k: 0, py: 0, open: true },
      floats = [...st.floats, it],
      was = this.height
    this.height = this.room(floats)
    if (!st.later.length && this.height > 0) {
      const now = this.sidesFor(need, true)
      if (
        now.crownH === sides.crownH &&
        now.crownH + (rows.at(-1)?.low || 0) <= this.height + FIT &&
        this.misplaced(rows, now) < 0 &&
        this.settle(rows, st.need, now, true)
      )
        return { ...next, floats }
    }
    this.height = was
    return { ...next, later: [...st.later, it] }
  }
  // השורה הראשונה שהרוחב שלה לא מתאים לטורים
  misplaced(rows, sides) {
    return rows.findIndex(r => {
      const y = r.st.open ? r.st.y + (r.st.l ? r.it.enter : r.it.top) : r.y,
        now = this.nearAt(sides, y, !r.st.open && r.st.held)
      return !(r.st.near && !r.st.open) && (now[0] !== r.near[0] || now[1] !== r.near[1])
    })
  }

  legalEnd({ it, st, line, closes, b, glued }) {
    const { items, C } = this,
      done = st.k + 1
    let after = b + 1
    while (items[after]?.float) after++
    this.look(after)
    const next = items[after]
    if (glued) return false
    if (closes) return !it.keepNext || !next || !!next.brk
    const prev = this.before(b)
    if (prev?.keepLines && done < prev.keepLines) return false
    if (it.keep) return false
    if (it.rows) return st.l + 1 >= it.rows.least && it.lines.length - st.l - 1 >= it.rows.rest
    if (it.widow === false || (this.loose && it.widow !== true)) return true
    const minimum = C.longBlocks && it.widow === true ? 2 : 1
    const widows = Math.max(minimum, C.widows)
    return done >= Math.max(minimum, C.orphans) && this.linesLeft(it, line, widows) >= widows
  }
  linesLeft(it, { next, near }, most) {
    let n = 0
    for (let l = next; l < it.seg.length && n < most; n++) l = this.line(it, l, near, 0).next
    return n
  }

  /** העמוד כשהגוף נגמר אחרי השורות rows: ביאורים בתחתית, הטורים, והמשך הפירושים מתחת לגוף.
   * strict – null אם ביאור חדש לא מתחיל כאן; end – איפה הגוף נגמר, כשאחרי השורות עברנו תמונה */
  settle(rows, need, sides, strict, end = rows.at(-1)?.next || this.first()) {
    const { at } = this,
      last = rows.at(-1),
      low = last?.low || 0,
      full = last?.full || 0,
      height = this.height - sides.crownH,
      // האזורים שבתחתית; שני הטורים אינם חלק מהם
      bottom = need.map((n, i) => (i < 2 ? at.lanes[i].n : n)),
      place = () => super.placeAreas(bottom, (height - low) * (this.share ? BELOW_PART : 1), strict)
    let notes, wrap
    if (this.inner.any) {
      // אילו הערות בתחתית – תלוי עד איפה הפירושים מגיעים, וזה תלוי במקום שההערות תופסות: שומרים להן עוד ועוד מקום
      for (let kept = 0; ; kept = notes.h) {
        wrap = this.wrapAt(need, sides, low, full, height - kept)
        if (!wrap) return null
        notes = this.inner.during(this.reach(wrap), place)
        if (!notes) return null
        if (notes.h <= kept + FIT) break
      }
    } else {
      notes = place()
      wrap = notes && this.wrapAt(need, sides, low, full, height - notes.h)
      if (!wrap) return null
    }
    for (const i of [0, 1]) if (!this.taking(i, need[i], wrap, notes, strict)) return null
    const h = sides.crownH + wrap.h + (wrap.below?.h || 0),
      { b, l, floats, later } = end
    return {
      ...{ b, l, h, notes, wrap, rows, sides, need, floats, later },
      text: h,
      size: rows.length,
      free: this.height - h - notes.h,
      next: last?.next
    }
  }

  // עד איפה כל פירוש מגיע בעמוד
  reach(wrap) {
    return wrap.ends.map((e, i) => wrap.below?.got[i]?.end || e)
  }

  // הטורים ומה שמתחתיהם, כשהגוף נגמר בגובה low ולכולם יחד יש room
  wrapAt(need, sides, low, full, room) {
    const over = Math.max(0, ...sides.cols.map(c => (c ? c.end - low : 0))),
      line = Math.max(0, ...sides.cols.map(c => c?.units[0]?.line.h || 0)) || 16,
      // מתחת לגוף נשארת שורה ריקה, ולידה הטור הצר ממשיך: כך ההמשך הרחב צמוד לטור שלו
      { pair, catching, crownAfter } = this.C.around,
      // הרווח שמתחת לגוף כמו הרווח שמעליו, כשהתבנית קובעת אותו. שומר הדף של הגוף עומד בתוכו
      blank = crownAfter ? Math.max(crownAfter * line, catching.letter) : Math.max(pair.below, catching.body),
      base =
        under(sides, low, line, crownAfter ? blank : catching.body, !!crownAfter) ||
        Math.max(full, low + (low ? blank : 0)),
      wide = room - base
    const build = (depth, h, below) => {
      const { crown, heads, lead, solo } = sides,
        cols = colsTo(sides, depth, this.lanes),
        ends = endsOf(sides, cols)
      return {
        ...{ crown, heads, lead, solo, cols, ends, low, h },
        below: below ? this.below(ends, need, cols, sides) : null
      }
    }
    if (over <= STAY * line + 1 && low + over <= room + FIT) {
      const got = build(Infinity, low, null)
      got.h = Math.max(low, ...got.cols.map(c => c?.bottom || 0))
      // הכתר הספיק לכל הפירוש, או שאין גוף ליד הטורים
      if (got.ends.every((e, i) => e.n >= need[i])) return got
    }
    if (wide > (sides.cols.some(Boolean) ? Math.max(ROOM * line, WIDE_LEAST) : 0)) {
      this.wide = wide
      const got = build(base, base, true)
      got.base = base
      got.spread = this.spreads(got, base)
      return got
    }
    if (low > room + FIT) return null
    const got = build(room, low, null)
    got.h = Math.max(low, ...got.cols.map(c => c?.bottom || 0))
    return got
  }
  // תוספת בין השורות של טור שממשיך מתחת לגוף, כדי שלא יישאר רווח בינו לבין ההמשך שלו
  spreads({ cols, below, solo }, base) {
    return cols.map((c, i) => {
      const gaps = c && below?.got[solo < 0 ? i : solo] ? c.units.length - 1 : 0
      return gaps ? Math.max(0, Math.min(SPREAD_MOST, (base - c.bottom) / gaps)) : 0
    })
  }
  below(ends, need, cols, sides) {
    const { pair, named } = this.C.around,
      // שמות המדורים מעל ההמשך – רק כשאין אותם בראש הטורים
      base = named && !sides.crown && !sides.heads && !cols.some(c => c?.title) ? named : pair,
      room = this.wide
    let best = null
    for (const p of [base, ...(this.tilt ? tilted(base) : [])]) {
      const got = fillPair(p, ends, need, room)
      if (!got) continue
      best ||= got
      if ([0, 1].every(i => ends[i].n >= need[i] || this.began(got.got[i]?.end || ends[i], need[i]))) return got
    }
    return (this.tilt && this.stacked(ends, need, room)) || best
  }
  // אחד מתחת לשני, כל אחד לרוחב העמוד: כשבזוג אין לשניהם מקום
  stacked(ends, need, room) {
    const { lanes, below } = this.C.around.pair
    if (ends.some((e, i) => e.n >= need[i])) return null
    for (const order of [
      [0, 1],
      [1, 0]
    ]) {
      const got = [null, null],
        bands = []
      let h = 0
      for (const i of order) {
        const lead = h ? below : 0,
          part = fillArea(lanes[i].wide, ends[i], need[i], room - h - lead)
        if (!part || !this.began(part.end, need[i])) break
        got[i] = part
        bands.push({ kind: 'flow-wide', widths: [1], cols: part.cols, lead })
        h += lead + part.h
      }
      if (bands.length === 2) return { bands, h, got }
    }
    return null
  }
  began(end, need) {
    return end.n >= need || (end.n === need - 1 && end.l > 0)
  }

  // רושם עד איפה הגיע פירוש i. false – העמוד לא יכול להיגמר כאן
  taking(i, need, wrap, notes, strict) {
    const from = this.at.lanes[i],
      down = wrap.below?.got[i],
      end = this.reach(wrap)[i]
    notes.at[i] = { ...from, ...end, need }
    if (end.n !== from.n || end.l !== from.l) notes.moved = true
    if (end.n >= need) return true
    notes.split = true
    if (!strict) return true
    // אין כאן ציון חדש: נשאר רק מה שהעמוד הקודם לא הספיק
    if (need === from.need) return true
    const c = this.crowded
    if (c && need === c.need[i] && need - c.first[i] > 1) return this.began(end, c.first[i] + 1)
    if (!this.began(end, need)) return false
    // כמה שורות של ביאור חדש יש בעמוד
    if (from.n < need - 1 || !from.l) {
      const above = [wrap.crown?.[i], ...(wrap.solo === i ? wrap.cols : [wrap.cols[i]])].flatMap(
        c => c?.units.filter(u => u.end.n === end.n && u.end.l) || []
      )
      notes.lines = Math.min(notes.lines, above.length + (down?.shown || 0) - this.wanting(i, need))
    }
    return true
  }

  // אין אף שורת גוף שנכנסת עם הביאורים שלה: עמוד של המשך בלבד, או שורה אחת בכל מקרה
  force() {
    if (this.flat) return super.force()
    const { at } = this,
      st = this.first(),
      it = this.items[st.b]
    this.height = this.room(st.floats)
    if (this.pending()) {
      if (this.height <= 0) return this.bare(st)
      const sides = this.sidesFor(st.need, false)
      let cut = null
      // בלי המשך של פירוש שבצד אין למי להשאיר מקום, והקבוצות שבתחתית ממלאות את העמוד
      const alone = this.C.grouped && [0, 1].every(i => at.lanes[i].n >= at.lanes[i].need)
      for (const share of alone ? [false] : [true, false]) {
        this.share = share
        cut = this.settle([], st.need, sides, false)
        this.share = false
        if (cut?.notes.moved || (cut && st.floats.length)) return cut
      }
      if (cut && at.lanes.some((p, i) => this.lanes[i].side && p.n < p.need)) return cut
      throw Error('ביאור אינו נכנס לעמוד במידות שנבחרו')
    }
    // תמונה גבוהה מעמוד
    if (it.float) return this.bare({ ...st, b: st.b + 1, floats: [it] })
    let sides = this.sidesFor(st.need, true),
      e = this.step(st, sides)
    sides = this.sidesFor(e.need, true)
    e = this.step(st, sides)
    const cut = this.settle([e], e.need, sides, false)
    if (cut) return cut
    return { ...this.bare(e.next, Math.min(this.height, e.low)), h: this.height, rows: [e], size: 1 }
  }
  // עמוד שהתוכן שלו גדול ממנו, בלי ביאורים
  bare({ b, l, need, floats, later }, h = 0) {
    return {
      ...{ b, l, h, floats, later, clipped: true, rows: [], size: 0 },
      notes: { areas: [], h: 0, at: this.at.lanes.map((p, i) => ({ ...p, need: need[i] })) },
      wrap: { crown: null, solo: -1, cols: [null, null], h, low: h, below: null }
    }
  }

  // השורה הבאה עד הציון שאין לו מקום (כמו partline.js)
  cutLine(free) {
    if (this.flat) return super.cutLine(free)
    this.share = this.loose = this.tilt = true
    const at = this.cuts().at(-1),
      got = this.partLine(at, free)
    this.share = this.loose = this.tilt = false
    return got
  }
  partLine(at, free) {
    const st = at?.next || this.first(),
      it = this.items[st.b]
    if (!it || it.brk || it.solid || it.rows || it.fig || it.heading || !it.seg.length) return null
    this.height = this.room(st.floats)
    const rows = at ? at.rows.slice(0, at.size) : [],
      need = rows.at(-1)?.need || st.need,
      whole = this.step(st, this.sidesFor(need, true))
    for (let k = whole.line.next - 1; k > st.l; k--) {
      if (!it.seg[k].notes || !it.seg[k - 1].sp) continue
      const e = this.clip(whole, k)
      if (!e) return null
      const sides = this.sidesFor(e.need, true),
        all = [...rows, e]
      if (sides.crownH + e.low > this.height + FIT || this.misplaced(all, sides) >= 0) continue
      const cut = this.settle(all, e.need, sides, true)
      if (cut && cut.free < free - this.lineHeight()) return cut
    }
    return null
  }

  // השורה whole עד הקטע k, או null כשנשאר ממנה מעט מדי
  clip({ it, st, y, near, line: { own } }, k) {
    const room = this.C.around.cw - this.taken(near) - it.style.sides - (st.l ? 0 : it.style.indent),
      line = this.fresh(it, { ...it, seg: it.seg.slice(0, k) }, st.l, near, own)
    if (line.w < room * CUT_LEAST) return null
    Object.assign(line, {
      to: this.measure(it).posAt(it, it.seg[k - 1].to),
      last: false,
      short: line.w < room * CUT_SHORT
    })
    return this.entry(it, st, y, line, near, k, false)
  }

  // ---- עמוד שנגמר לפני ציון ----
  // פירוש שנפתח מצר את השורה, והציון שלו גולש ממנה לשורה הבאה: לפי שורות שלמות אין אז סוף שמתאים לעמוד. כאן קובעים
  // קודם אילו ביאורים בעמוד, ובונים את הגוף עד הציון שאחריהם
  byMarks(free) {
    const st = this.first(),
      need = st.need.slice()
    let best = null
    this.share = this.loose = this.tilt = true
    for (let k = 0; k <= MARKS; k++) {
      const sides = this.sidesFor(need, true),
        { rows, ends, lane } = this.untilMark(st, need, sides)
      if (ends && rows.length && this.misplaced(rows, sides) < 0) {
        const cut = this.settle(rows, need.slice(), sides, true)
        if (cut && cut.free < (best || { free }).free - this.lineHeight()) best = cut
      }
      if (lane == null) break
      need[lane]++
    }
    this.share = this.loose = this.tilt = false
    return best && Object.assign(best, { legal: true })
  }
  // השורות עד הציון הראשון שאינו ב־need; lane – האזור שלו. ends – העמוד יכול להיגמר בהן
  untilMark(st, need, sides) {
    const rows = []
    for (;;) {
      const it = this.items[st.b]
      this.look(st.b)
      if (!it || it.brk || it.float) return { rows, ends: false }
      const e = this.step(st, sides)
      if (sides.crownH + e.low > this.height + FIT) return { rows, ends: false }
      const seen = st.need.slice(),
        over = e.line.notes.findIndex(lane => ++seen[lane] > need[lane])
      if (over < 0) {
        rows.push(e)
        st = e.next
        continue
      }
      const lane = e.line.notes[over],
        last = rows.at(-1)
      if (!it.solid && !it.rows && !it.fig && !it.heading) {
        let k = st.l
        for (let left = over; (left -= it.seg[k].notes?.length || 0) >= 0;) k++
        const part = k > st.l && it.seg[k - 1].sp && this.clip(e, k)
        if (part && part.line.notes.length === over) return { rows: [...rows, part], ends: true, lane }
      }
      return { rows, ends: !over && !!last && this.legalEnd(last), lane }
    }
  }

  // ---- שורה שיש בה כמה ציונים של אותו פירוש ----
  // רק הביאור האחרון של הפירוש רשאי להמשיך בעמוד הבא, ולכן שורה שהביאור הראשון שלה ארוך נדחית לעמוד הבא. כשגם עמוד
  // חדש לא מספיק לה, הדחייה רק משאירה עמוד ריק: השורה נשארת כאן, והביאור השני מתחיל מיד כשהראשון נגמר
  choose() {
    const cut = this.fullest(),
      least = this.lineHeight()
    if (!this.gapes(cut)) return cut
    this.crowded = this.crowdedLine(cut)
    if (!this.crowded) return cut
    const other = super.choose()
    this.crowded = null
    return other && (!cut || other.free < cut.free - least) ? other : cut
  }
  // בעמוד נשאר רווח גדול, או שאין בו מקום לאף שורה
  gapes(cut) {
    return !this.flat && this.C.full && !cut?.stop && !(cut?.free <= this.lineHeight() * LOOSE_FROM)
  }
  fullest() {
    const cut = super.choose()
    return (this.gapes(cut) && this.byMarks(cut ? cut.free : Infinity)) || cut
  }
  crowdedLine(cut) {
    this.share = this.loose = this.tilt = true
    const st = this.cuts().at(-1)?.next || this.first(),
      it = this.items[st.b]
    this.share = this.loose = this.tilt = false
    if (!it || it.brk || it.float) return null
    const { need } = this.step(st, this.sidesFor(st.need, true)),
      many = [0, 1].filter(i => need[i] - st.need[i] > 1)
    return many.length && !this.fitsLater(cut, st, many) ? { first: st.need, need } : null
  }
  // אם העמוד ייגמר ב־cut, הציונים של השורה ייכנסו כראוי באחד העמודים הבאים. מעמדים אותם באמת, כי השורות נשברות שם
  // אחרת, ומה שנמשך מהעמוד הזה תופס בהם מקום. cut ריק – העמוד הזה עצמו
  fitsLater(cut, st, many) {
    const { at, floats, sides, height } = this
    let fits = false
    this.sides = new Map()
    for (let k = 0; k < TRIES; k++) {
      if (cut) this.at = { b: cut.b, l: cut.l, lanes: cut.notes.at, floats: cut.later }
      if (!this.items[this.at.b] || this.items[this.at.b].brk) break
      this.floats = this.carried()
      this.sides.clear()
      cut = this.fullest() || this.force()
      const ends = cut.notes.at
      if (many.every(i => ends[i].need > st.need[i])) {
        fits = many.every(i => this.began(ends[i], ends[i].need))
        break
      }
    }
    Object.assign(this, { at, floats, sides, height })
    return fits
  }

  // ---- העמוד שנבחר ----
  lineHeight() {
    return this.items[this.at.b]?.lines?.[0]?.h || 24
  }
  nudge(pick, all) {
    if (this.flat) return super.nudge(pick, all)
    const k = pick.l && this.items[pick.b].nudge,
      got = k > 0 && all.filter(c => c.b === pick.b && c.size <= pick.size).at(-1 - k)
    return got ? { ...got, nudged: true } : pick
  }
  // ליד הפירושים הגוף נמתח פחות (stretched), ולכן אין לסמוך על כך שהרווח ייבלע בו
  absorbed(cut) {
    return !!this.flat && super.absorbed(cut)
  }
  stretched(cut, body) {
    if (this.flat) return super.stretched(cut, body)
    if (!this.C.full || cut.nudged) return 0
    const { wrap } = cut,
      base = wrap.below ? wrap.base : wrap.low,
      rows = cut.rows.slice(0, cut.size),
      widens = rows.some(r => this.count(r.near) < this.count(rows[0].near)),
      free = cut.free - (cut.notes.areas.length ? this.C.spare : 0) + wrap.h - base,
      // שורה צרה שיורדת מתחת לסוף הטור שלה נראית כטעות, ולכן הגוף נמתח שם רק מעט
      most = widens ? Math.min(free, this.lineHeight()) : free
    if (!wrap.below) {
      const added = stretchPage(body, most, this.lineHeight()),
        h = Math.max(wrap.h, base + added)
      cut.wrap = { ...wrap, h, base: base + added }
      return h - wrap.h
    }
    // ההמשך הרחב יורד עם הגוף, ולכן הגוף נמתח רק עד שהטורים שלצדו יכולים להגיע
    let added = Math.max(0, Math.min(most, stretchRoom(body, this.lineHeight())))
    const longer = this.lengthened(cut, base + added)
    for (const [i, c] of (longer || wrap).cols.entries()) {
      if (!c || !(longer || wrap).below.got[wrap.solo < 0 ? i : wrap.solo]) continue
      added = Math.min(added, Math.max(0, c.bottom + (c.units.length - 1) * SPREAD_MOST - base))
    }
    added = stretchPage(body, added, this.lineHeight())
    if (!added) return 0
    const now = { ...wrap, ...(longer && this.lengthened(cut, base + added)), h: wrap.h + added, base: base + added }
    cut.wrap = { ...now, low: wrap.low + added, spread: this.spreads(now, now.base) }
    this.reach(now).forEach((e, i) => Object.assign(cut.notes.at[i], e))
    return added
  }
  // הגוף התארך: הטורים שלצדו ממשיכים עד base, ומתחתיו נשאר פחות. null – הפירושים היו מגיעים לפחות
  lengthened(cut, base) {
    const { wrap, need, sides, notes } = cut,
      cols = colsTo(sides, base, this.lanes),
      ends = endsOf(sides, cols)
    this.wide = wrap.h - wrap.base + cut.free
    const below = this.below(ends, need, cols, sides),
      now = [0, 1].map(i => below?.got[i]?.end || ends[i])
    if (!below || now.some((e, i) => e.n < notes.at[i].n || (e.n === notes.at[i].n && e.l < notes.at[i].l))) return null
    if (below.h > wrap.below.h + FIT) return null
    if (this.inner.any && this.dueBy(now, need) > this.dueBy(this.reach(wrap), need)) return null
    return { cols, ends, below }
  }
  // כמה הערות מגיעות לתחתית העמוד כשהפירושים נגמרים ב־ends
  dueBy(ends, need) {
    return this.inner.during(ends, () =>
      this.lanes.reduce(
        (sum, lane, i) => sum + (i < 2 || lane.side ? 0 : this.inner.due(i, this.at.lanes[i], need[i], ends).need),
        0
      )
    )
  }
  /** השורות של כל פסקה בעמוד: עותק של הפסקה, ובו רק השורות שכאן. שורה ריקה לפניהן ואחריהן – כשהפסקה נמשכת */
  bodyRuns(cut) {
    if (this.flat) return super.bodyRuns(cut)
    this.picked = cut
    const pieces = []
    let group = []
    const close = () => {
      if (!group.length) return
      const [first] = group,
        end = group.at(-1),
        { it } = first
      if (it.solid)
        pieces.push({
          block: { ...it, ...it.fits[first.near[0] + 2 * first.near[1]] },
          ...{ from: first.l, to: end.l + 1, near: first.near }
        })
      else {
        const lines = group.map(e => e.line),
          from = first.l ? 1 : 0
        const all = [...(from ? [ELSEWHERE] : []), ...lines, ...(end.closes ? [] : [ELSEWHERE])]
        pieces.push({ block: { ...it, lines: all }, from, to: from + lines.length })
      }
      group = []
    }
    for (const e of cut.rows.slice(0, cut.size)) {
      if (group.length && group[0].b !== e.b) close()
      group.push(e)
    }
    close()
    return pieces.length ? [{ band: pieces[0].block.band, pieces }] : []
  }
  anchors(runs, lane, y) {
    return super.anchors(runs, lane, y + (this.picked?.sides?.crownH || 0))
  }
}

/** קטע של הגוף כשהטורים עומדים בצד הנכון לעמוד הזה. swap – הפירוש הראשון משמאל
 * @returns {{ part: any, right: number, left: number }} right, left – הרווח שמשאירה יחידה שלמה לטורים */
export function facing(p, swap, outer) {
  const b = p.block,
    sides = near => {
      const taken = near.map((on, i) => (on ? outer[i] : 0))
      return swap ? taken.reverse() : taken
    }
  if (b.solid) {
    const [right, left] = sides(p.near)
    return { part: p, right, left }
  }
  const ltr = isLtr(b),
    lines = b.lines.map(l => {
      if (!l.near) return l
      const [right, left] = sides(l.near)
      const own = ltr ? left : right
      return { ...l, start: l.own + own, end: l.ownEnd + (ltr ? right : left), capAt: own }
    })
  const fig = b.fig && !p.from && b.lines[0].near ? { ...b.fig, el: moved(b.fig.el, sides(b.lines[0].near)) } : b.fig
  return { part: { ...p, block: { ...b, lines, fig } }, right: 0, left: 0 }
}
// התמונה שבראש הפסקה זזה עם השורות שלידה
function moved(el, [right, left]) {
  const out = el.cloneNode(true),
    side = el.style.right ? 'right' : 'left'
  out.style[side] = parseFloat(el.style[side]) + (side === 'right' ? right : left) + 'px'
  return out
}
