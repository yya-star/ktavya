// חלוקה לעמודים: חשבון על גבהים של שורות, בלי לגעת בדף.
// הגוף ממלא את ראש העמוד, וכל הביאורים שהציון שלהם בעמוד – באזור התחתון. ביאור מתחיל בעמוד של הציון שלו
// (שתי שורות; ואם נשאר רווח ריק – גם שורה אחת), ורק האחרון בכל אזור רשאי להמשיך בעמוד הבא

import { fillArea } from './notes.js'
import { fillPair } from './pair.js'
import { balance, split, leftover, stretch } from './columns.js'
import { stretchPage } from './fill.js'
import { entry } from './resume.js'
import { MM } from '../../util.js'

const FIT = 0.05,
  FLOAT_GAP = 4 * MM, // .flow-floats
  LOOSE_FROM = 2.5, // רווח של יותר מכך שורות – מותרת שורה בודדת של פסקה בקצה העמוד
  BELOW_PART = 0.45 // האזורים התחתונים לא לוקחים יותר מזה מהאזור שמעליהם

/** @param {any[]} items @param {any[]} lanes
 * @param {{ pair: any, height: number, gap: number, widows: number, orphans: number, fill: boolean, full: boolean,
 * spare: number, align: boolean }} C full – עמודים מלאים; spare – כמה מהרווח שמעל הביאורים התכווץ (gap) */
export class Flow {
  /** @param {import('./resume.js').Resume | null} [resume] העימוד הקודם, כשיש */
  constructor(items, lanes, C, resume = null) {
    Object.assign(this, { items, lanes, C, resume })
    this.log = [] // לכל עמוד – המצב שבו התחיל, ומה שיש בו (data)
    this.finished = false
    this.seen = 0
    // מיקום: בלוק ושורה בגוף; בכל אזור – ביאור ושורה, וכמה ביאורים כבר עוגנו
    this.at = { b: 0, l: 0, lanes: lanes.map(() => ({ n: 0, l: 0, need: 0 })), floats: [] }
    this.parity = null
    this.across = false
    this.share = false // האזור העליון משאיר מקום לאזורים שמתחתיו
    this.loose = false // מותרת שורה בודדת של פסקה
    this.section = true // העמוד הבא פותח מקטע ("עמוד ראשון שונה")
    this.met = null // מאיזה עמוד המשיך העימוד הקודם, ומאיזה עמוד כאן
    this.reused = resume ? resume.start(this) : 0
  }

  pending(at = this.at) {
    return at.floats.length > 0 || at.lanes.some(p => p.n < p.need)
  }
  get done() {
    return this.finished || (this.at.b >= this.items.length && !this.pending())
  }

  /** בונה את העמוד הבא, או לוקח את כל מה שנשאר מהעימוד הקודם */
  next() {
    const rest = this.resume?.meet(this)
    if (rest) {
      this.met = { from: rest.from, at: this.log.length }
      this.log.push(...rest.log)
      this.finished = true
      return
    }
    const page = entry(this)
    this.seen = this.at.b
    page.data = this.build()
    page.seen = Math.max(this.seen, this.at.b)
    this.log.push(page)
  }
  build() {
    const { items, at } = this
    while (items[at.b]?.brk && !this.pending()) {
      if (items[at.b].parity) this.parity = items[at.b].parity
      if (items[at.b].section) this.section = true
      at.b++
    }
    if (this.parity) {
      const odd = (this.log.length + 1) % 2 === 1,
        want = this.parity === 'odd'
      this.parity = null
      if (odd !== want) return { blank: true, body: [], areas: [] }
    }
    this.floats = this.carried()
    const cut = this.fuller(this.choose()) || this.force(),
      body = this.bodyRuns(cut),
      // הגוף נגמר לפני סוף העמוד: סוף החיבור, מקטע או מעבר עמוד
      short = !!cut.stop || cut.b >= this.items.length,
      grown = short ? 0 : this.stretched(cut, body),
      side = this.side(cut, body)
    const page = {
      body,
      side,
      floats: cut.floats,
      floatHeight: this.floatHeight(cut.floats),
      areas: cut.notes.areas,
      bodyHeight: grown ? Math.max(cut.h, cut.text + grown) : cut.h,
      notesHeight: cut.notes.h,
      notesGap: this.C.gap,
      clipped: !!cut.clipped,
      short,
      section: this.section
    }
    this.across = false
    this.section = false
    this.at = { b: cut.b, l: cut.l, lanes: cut.notes.at, floats: cut.later }
    return page
  }
  // מחלק את הרווח שנשאר בעמוד בתוך הגוף; גם המרווח שאחרי הפסקה האחרונה הוא חלק ממנו
  stretched(cut, body) {
    if (!this.C.full || cut.text == null || cut.nudged) return 0
    const free = cut.free + cut.h - cut.text - (cut.notes.areas.length ? this.C.spare : 0)
    return stretchPage(body, free, this.lineHeight())
  }
  /** חיבור בלי תוכן: עמוד אחד ריק */
  blank() {
    this.log.push({ ...entry(this), data: { body: [], areas: [], section: true } })
  }
  // עד איזה בלוק העמוד תלוי בחיבור
  look(b) {
    if (b > this.seen) this.seen = b
  }

  // כל נקודות הסיום האפשריות של הגוף בעמוד, עם הביאורים שלהן
  cuts() {
    const { items, at } = this,
      out = []
    let { b, l } = this.at,
      h = 0,
      misses = 0,
      run = null
    let floats = this.floats,
      later = at.floats.slice(floats.length),
      height = this.room(floats)
    const need = at.lanes.map(p => p.need)
    while ((this.look(b), b < items.length && !items[b].brk)) {
      const it = items[b],
        n = it.lines.length
      if (it.float) {
        // תמונה בראש העמוד או בתחתיתו: נכנסת – בעמוד הזה; לא נכנסת – בעמוד הבא, והטקסט ממשיך כאן
        const more = this.room([...floats, it])
        // גבוהה מעמוד שלם – עמוד משלה (force)
        if (more < 0 && !out.length && !h && !floats.length) return out
        if (!later.length && h <= more + FIT && this.place(need, more - Math.min(h, more), true)) {
          floats = [...floats, it]
          height = more
        } else later = [...later, it]
        b++
        const free = height - Math.min(h, height),
          notes = this.place(need, free, true)
        if (notes) {
          const body = Math.min(h, height - notes.h),
            legal = out.at(-1)?.legal ?? true
          out.push({
            b,
            l: 0,
            h: body,
            legal,
            floats,
            later,
            notes,
            free: height - body - notes.h,
            run: out.at(-1)?.run
          })
        }
        continue
      }
      if (run?.band !== it.band) run = { band: it.band, units: [], top: h + (l ? 0 : it.top - it.padTop), height: 0 }
      const cols = it.band.cols
      if (cols === 1) h += l ? it.enter : it.top
      while (l < n) {
        const line = it.lines[l]
        if (cols === 1) h += line.h
        else {
          run.units.push(this.unit(b, l, run.units.length))
          run.height = balance(run.units, run.units.length, cols, run.height || run.units[0].h, height - run.top)
          h = run.top + run.height
        }
        if (h > height + FIT) return out
        for (const lane of line.notes) need[lane]++
        l++
        const end = l === n,
          total = h + (end ? (cols === 1 ? it.bottom : it.bottom - it.padBottom) : cols === 1 ? it.padBottom : 0)
        const cut = { b: end ? b + 1 : b, l: end ? 0 : l, h: total, legal: this.legal(b, l), floats, later }
        if (cols > 1) cut.run = { units: run.units, n: run.units.length, cols, height: run.height }
        // המרווח שאחרי הפסקה האחרונה יכול להישאר מחוץ לעמוד
        cut.text = Math.min(total, end ? h + (cols === 1 ? it.padBottom : 0) : total)
        const room = height - cut.text
        cut.notes = this.place(need, room, true)
        if (cut.notes) {
          cut.h = Math.min(total, height - cut.notes.h)
          cut.free = height - cut.h - cut.notes.h
          out.push(cut)
          misses = 0
        } else if (++misses > 4) return out
      }
      h += cols === 1 ? it.bottom : it.bottom - it.padBottom
      b++
      l = 0
    }
    if (out.length) out.at(-1).stop = out.at(-1).b === b
    return out
  }

  // "שמור יחד" שומר פסקה בטור אחד. כשזה משאיר רווח גדול בעמוד – היא רשאית לעבור מטור לטור באותו עמוד
  fuller(cut) {
    const tall = this.lineHeight() * 2.5
    if (!cut?.run || cut.stop || cut.free < tall || !cut.run.units.some(u => this.items[u.b].keep)) return cut
    this.across = true
    const other = this.choose()
    if (other && other.free < cut.free - tall / 2) return other
    this.across = false
    return cut
  }

  // שורה כיחידה בטור (columns.js). בין הטורים מותרת גם שורה בודדת של פסקה, אבל כותרת – רק עם שתי שורות אחריה
  unit(b, l, index) {
    const it = this.items[b],
      line = it.lines[l],
      // פסקה ארוכה מטור לא יכולה להישאר בטור אחד
      whole = it.keep && !this.across && it.lines.reduce((a, x) => a + x.h, 0) < this.C.height * 0.9,
      prev = this.before(b),
      last = l + 1 === it.lines.length
    return {
      b,
      l,
      h: line.h + (l ? 0 : it.padTop) + (last ? it.padBottom : 0),
      base: line.base + (l ? 0 : it.padTop),
      before: l || !index ? 0 : prev.bottom - prev.padBottom + it.top - it.padTop,
      enter: l ? it.enter : 0,
      leave: last ? 0 : it.padBottom,
      forced: !l && !!it.colStart,
      open: l
        ? !whole &&
          l >= Math.max(prev?.keepLines || 0, prev?.heading && !it.rows ? 2 : 0, it.glue || 0, it.rows?.least || 0)
        : !prev?.keepNext
    }
  }

  // מותר לסיים כאן עמוד? שורה יתומה, "שמור עם הבאה", "שמור יחד", שורות אחרי כותרת
  legal(b, l) {
    const { items, C } = this,
      it = items[b],
      n = it.lines.length
    let after = b + 1
    while (items[after]?.float) after++
    this.look(after)
    const next = items[after]
    if (l === n) return !it.keepNext || !next || !!next.brk
    const prev = this.before(b)
    if (it.glue && l < it.glue) return false
    if (prev?.keepLines && l < prev.keepLines) return false
    if (it.keep) return false
    if (it.rows) return l >= it.rows.least && n - l >= it.rows.rest
    if (it.widow === false || (this.loose && it.widow !== true)) return true
    return n - l >= C.widows && l >= C.orphans
  }

  // הבלוק שלפני b בטקסט, בלי תמונות שעברו לראש העמוד או לתחתיתו
  before(b) {
    while (this.items[--b]?.float);
    return this.items[b]
  }

  choose() {
    let got = this.best()
    if (!got) {
      // אין מקום לשורה עם כל הביאורים שלה, אלא אם כל אזור ישאיר מקום לאחרים
      this.share = true
      got = this.best()
      this.share = false
    }
    if (!got) return null
    const { pick } = got,
      lineH = this.lineHeight()
    if (this.C.full && !pick.stop && pick.notes.areas.length) {
      // נשאר רווח ריק: ניסיון שבו האזור העליון משאיר מקום לביאורים שמתחתיו, ואם צריך – גם עם שורה בודדת של פסקה
      for (const [key, from] of [
        ['share', 0.8],
        ['loose', LOOSE_FROM]
      ]) {
        if (got.pick.free <= lineH * from) break
        this[key] = true
        const other = this.best()
        if (other && other.pick.free < got.pick.free - 1) got = other
        else this[key] = false
      }
      this.share = this.loose = false
    }
    return this.nudge(this.even(got.pick, got.pool), got.all)
  }

  // נקודת הסיום הטובה ביותר, לפי מה שמותר עכשיו
  best() {
    const all = this.cuts()
    if (!all.length) return null
    const lineH = this.lineHeight(),
      legal = all.filter(c => c.legal || c.stop),
      pool = legal.length ? legal : all
    const strict = pool.filter(c => c.notes.lines >= 2)
    let pick = strict.at(-1) || pool.at(-1)
    if (this.C.fill && !pick.stop && pick.free > lineH * 0.8) {
      const more = pool.at(-1)
      if (more.free < pick.free - 1) pick = more
    }
    // ביאור שנחתך לעמוד הבא: אם גוף קצר במעט משלים את כל הביאורים בלי רווח ריק – עדיף
    if (pick.notes.split && !pick.stop) {
      const whole = pool.findLast(c => !c.notes.split && c.free < lineH * 1.5)
      if (whole) pick = whole
    }
    return { pick, pool: strict.includes(pick) ? strict : pool, all }
  }
  // טורים שגם היישור לא משווה: אם גוף קצר במעט נותן טורים שווים, עדיפה שורה ריקה בתחתית הגוף
  even(pick, pool) {
    if (!this.C.align || !pick.run || pick.stop) return pick
    const { units, n, cols } = pick.run,
      left = c => leftover(units, split(units, c.run.n, cols, c.run.height))
    if (left(pick) < 1) return pick
    const near = pool.filter(c => c.run?.units === units && c.run.n < n && c.run.n >= n - 2 * cols),
      most = Math.max(pick.free, 0) + this.lineHeight() * 1.5
    return near.findLast(c => c.free < most && left(c) < 1) || pick
  }
  // "ליטוש עמוד": שורות שהמשתמש העביר לעמוד הבא
  nudge(pick, all) {
    const k = pick.l && this.items[pick.b].nudge
    const got = k > 0 && all.find(c => c.b === pick.b && c.l === pick.l - k)
    return got ? { ...got, nudged: true } : pick
  }
  lineHeight() {
    return this.items[this.at.b]?.lines?.[this.at.l]?.h || 24
  }

  // אין אף שורת גוף שנכנסת עם הביאורים שלה: עמוד של המשך ביאורים, או שורה אחת בכל מקרה (עם דיווח)
  force() {
    const { at, items, C } = this
    if (this.pending()) {
      const notes = this.place(
        at.lanes.map(p => p.need),
        this.room(this.floats),
        false
      )
      const moved = notes?.moved || this.floats.length || at.lanes.some((p, i) => this.lanes[i].side && p.n < p.need)
      if (!moved) throw Error('ביאור אינו נכנס לעמוד במידות שנבחרו')
      const floats = this.floats,
        clipped = this.room(floats) < 0
      return { b: at.b, l: at.l, h: 0, notes, floats, later: at.floats.slice(floats.length), clipped }
    }
    const it = items[at.b]
    if (it.float) {
      const notes = this.place(
        at.lanes.map(p => p.need),
        0,
        false
      )
      return { b: at.b + 1, l: 0, h: 0, notes, floats: [it], later: [], clipped: this.room([it]) < 0 }
    }
    const line = it.lines[at.l],
      end = at.l + 1 === it.lines.length,
      need = at.lanes.map(p => p.need)
    for (const lane of line.notes) need[lane]++
    const tall = (at.l ? it.enter : it.top) + line.h,
      h = Math.min(C.height, tall)
    const notes = this.place(need, C.height - h, false) || {
      areas: [],
      h: 0,
      at: at.lanes.map((p, i) => ({ ...p, need: need[i] }))
    }
    return {
      b: end ? at.b + 1 : at.b,
      l: end ? 0 : at.l + 1,
      h,
      notes,
      floats: [],
      later: [],
      clipped: tall > C.height + FIT
    }
  }

  /** הגוף של העמוד: רצפים של פסקאות באותו מספר טורים. רצף בטור אחד – pieces; בכמה – columns */
  bodyRuns(cut) {
    const runs = []
    for (let b = this.at.b; b <= cut.b && b < this.items.length; b++) {
      const it = this.items[b]
      if (it.brk || it.float) continue
      const from = b === this.at.b ? this.at.l : 0,
        to = b === cut.b ? cut.l : it.lines.length
      if (to <= from) continue
      let run = runs.at(-1)
      if (run?.band !== it.band) runs.push((run = { band: it.band, pieces: [] }))
      run.pieces.push({ block: it, from, to })
    }
    for (const run of runs) if (run.band.cols > 1) this.divide(run)
    return runs
  }

  // מחלק רצף לטורים
  divide(run) {
    const units = []
    for (const { block, from, to } of run.pieces) {
      const b = this.items.indexOf(block, this.at.b)
      for (let l = from; l < to; l++) units.push(this.unit(b, l, units.length))
    }
    const { cols } = run.band,
      // שורה שגבוהה מהעמוד (force) – בגובה שלה
      height = balance(units, units.length, cols, units[0].h, Math.max(this.C.height, units[0].h)),
      ends = split(units, units.length, cols, height),
      extra = this.C.align ? stretch(units, ends) : []
    const first = run.pieces[0],
      last = run.pieces.at(-1)
    run.top = first.from ? 0 : first.block.top - first.block.padTop
    run.bottom = last.to < last.block.lines.length ? 0 : last.block.bottom - last.block.padBottom
    run.height = height
    let s = 0
    run.columns = ends.map((e, c) => {
      const col = []
      for (let i = s; i < e; i++) {
        const u = units[i],
          p = col.at(-1)
        if (p?.block === this.items[u.b]) p.to = u.l + 1
        else
          col.push({
            block: this.items[u.b],
            from: u.l,
            to: u.l + 1,
            above: i === s ? 0 : u.before + (extra[c]?.para || 0),
            spread: extra[c]?.line || 0
          })
      }
      s = e
      return col
    })
  }

  // ---- תמונות בראש העמוד ובתחתיתו ----
  floatHeight(list) {
    const of = place => {
      const some = list.filter(b => b.float === place)
      return some.reduce((a, b) => a + b.lines[0].h, some.length ? FLOAT_GAP : 0)
    }
    return { top: of('top'), bottom: of('bottom') }
  }
  room(list) {
    const { top, bottom } = this.floatHeight(list)
    return this.C.height - top - bottom
  }
  // מה שנדחה מהעמוד הקודם נכנס ראשון, כמה שיש לו מקום
  carried() {
    const list = this.at.floats
    let k = Math.min(1, list.length)
    while (k < list.length && this.room(list.slice(0, k + 1)) >= 0) k++
    return list.slice(0, k)
  }

  // ---- כותרות צד ----
  /** כותרות הצד של העמוד; מקדם את המקום שלהן */
  side(cut, runs) {
    const i = this.lanes.findIndex(l => l.side),
      to = cut.notes.at[i]
    if (!to || to.n >= to.need) return null
    const anchors = this.anchors(runs, i, this.floatHeight(cut.floats).top),
      got = this.lanes[i].notesAt.place(this.log.length, to, to.need, anchors, this.C.height)
    Object.assign(to, got.end)
    return got
  }
  // הגובה בעמוד של כל שורה שיש בה ציון של כותרת צד
  anchors(runs, lane, y) {
    const out = [],
      { atTop } = this.lanes[lane].notesAt
    const walk = ({ block, from, to, spread = 0 }, y) => {
      const top = y,
        first = block.lines[from]
      for (let l = from; l < to; l++) {
        const line = block.lines[l]
        for (const x of line.notes)
          if (x === lane)
            out.push(atTop ? { y: top, base: first.base } : { y, base: block.rows || block.solid ? 0 : line.base })
        y += line.h + (l + 1 < to ? spread : 0)
      }
      return y
    }
    for (const run of runs) {
      if (!run.columns)
        for (const p of run.pieces)
          y =
            walk(p, y + (p.lead || 0) + (p.from ? p.block.enter : p.block.top)) +
            (p.to < p.block.lines.length ? 0 : p.block.bottom)
      else {
        for (const col of run.columns) {
          let at = y + run.top
          for (const p of col)
            at = walk(p, at + p.above + (p.from ? p.block.enter : p.block.padTop)) + p.block.padBottom
        }
        y += run.top + run.height + run.bottom
      }
    }
    return out
  }

  // ---- האזור התחתון ----
  // הגובה שצריכים האזורים שמתחת לאזור i
  below(i, need, room) {
    const { lanes, at } = this,
      rest = lanes.flatMap((lane, k) => (k > i && !lane.side && at.lanes[k].n < need[k] ? [k] : []))
    return rest.reduce((a, k) => {
      const got = fillArea(lanes[k], at.lanes[k], need[k], (room * BELOW_PART) / rest.length)
      return a + lanes[k].topAfter + (got?.h || 0)
    }, 0)
  }
  /** הביאורים עד need בכל אזור, בגובה room. strict – null אם ביאור חדש לא מתחיל כאן */
  place(need, room, strict) {
    return this.placeAreas(need, room, strict) || (this.share ? this.placeAreas(need, room, strict, true) : null)
  }
  // share – כל אזור משאיר מקום לאלה שמתחתיו, גם כשהוא עצמו נמשך לעמוד הבא
  placeAreas(need, room, strict, share = false) {
    const base = this.at.lanes,
      out = { areas: [], h: 0, at: [], lines: Infinity, split: false, moved: false }
    let y = 0
    // רושם מה נכנס מהאזור; false – העמוד לא יכול להיגמר כאן
    const take = (i, got) => {
      const p = base[i],
        end = out.at[i]
      if (p.n >= need[i]) return true
      if (got) {
        Object.assign(end, got.end)
        out.moved = true
      }
      if (end.n >= need[i]) return true
      out.split = true
      if (!strict) return true
      // רק הביאור האחרון רשאי להמשיך בעמוד הבא, ורק אם התחיל כאן
      if (!got || end.n < need[i] - 1 || !end.l) return false
      if (!(p.n === need[i] - 1 && p.l)) out.lines = Math.min(out.lines, got.shown)
      return true
    }
    for (let i = 0; i < this.lanes.length; i++) out.at.push({ n: base[i].n, l: base[i].l, need: need[i] })
    const { pair } = this.C
    if (pair) {
      const got = fillPair(pair, base, need, room - this.C.gap - (share ? this.below(1, need, room) : 0))
      if (got) {
        out.areas.push(...got.bands)
        y = this.C.gap + got.h
      }
      for (const i of [0, 1]) if (!take(i, got?.got[i])) return null
    }
    for (let i = pair ? 2 : 0; i < this.lanes.length; i++) {
      const lane = this.lanes[i]
      if (lane.side || base[i].n >= need[i]) continue
      const top = y ? lane.topAfter : this.C.gap + lane.top
      // מתחת לזוג שנמשך לעמוד הבא אין ביאורים אחרים
      const got =
        pair && out.split && !share
          ? null
          : fillArea(lane, base[i], need[i], room - y - top - (share ? this.below(i, need, room) : 0))
      if (got) {
        out.areas.push({ head: lane.head, widths: Array(lane.cols).fill(1), cols: got.cols })
        y += top + got.h
      }
      if (!take(i, got)) return null
    }
    out.h = y
    return out
  }
}
