// חלוקה לעמודים: חשבון על גבהים של שורות, בלי לגעת בדף.
// הגוף ממלא את ראש העמוד, וכל הביאורים שהציון שלהם בעמוד – באזור התחתון. ביאור מתחיל בעמוד של הציון שלו
// (שתי שורות; ואם נשאר רווח ריק – גם שורה אחת), ורק האחרון בכל אזור רשאי להמשיך בעמוד הבא

import { fillArea } from './notes.js'
import { fillPair, tilted } from './pair.js'
import { Inner } from './inner.js'
import { partLines } from './partline.js'
import { respaced } from './respace.js'
import { balance, split, leftover, stretch, uneven, holes } from './columns.js'
import { heightOf, offGrid, snap } from './grid.js'
import { justifyPage, stretchPage, stretchRoom, rowRoom } from './fill.js'
import { entry } from './resume.js'
import { MM } from '../../util.js'

const FIT = 0.05,
  FLOAT_GAP = 4 * MM, // .flow-floats
  CUT_FROM = 1.5, // רווח של יותר מכך שורות – השורה הבאה נחתכת לפני ציון שאין לו מקום
  LOOSE_FROM = 2.5, // רווח של יותר מכך שורות – מותרת שורה בודדת של פסקה בקצה העמוד
  BELOW_PART = 0.45, // האזורים התחתונים לא לוקחים יותר מזה מהאזור שמעליהם
  BELOW_MOST = 0.8 // ורק כשבלי זה השורה לא נכנסת לעמוד בכלל – עד כדי כך

// הרווח שבין שתי פסקאות לפי העיצוב שלהן
const gapOf = (it, prev) => prev.bottom - prev.padBottom + it.top - it.padTop

/** @param {any[]} items @param {any[]} lanes
 * @param {{ pairs: Map<number, any>, between: number, grouped: boolean, height: number, gap: number, widows: number, orphans: number, fill: boolean, full: boolean,
 * spare: number, align: boolean, pitches: Map<any, number>, vertical: { mode: string, lines: number, paras: number } | null }} C full – עמודים מלאים; spare – כמה מהרווח שמעל הביאורים התכווץ (gap);
 * pairs – הזוגות לפי האזור הראשון שלהם; between – המרווח בין אזור לאזור; grouped – קבוצות שהמשתמש סידר */
export class Flow {
  /** @param {import('./resume.js').Resume | null} [resume] העימוד הקודם, כשיש */
  constructor(items, lanes, C, resume = null) {
    // עותק: פסקה שאחת השורות שלה נחתכה מוחלפת כאן (partline.js)
    Object.assign(this, { items: items.slice(), lanes, C, resume })
    this.heights = new WeakMap()
    this.log = [] // לכל עמוד – המצב שבו התחיל, ומה שיש בו (data)
    this.finished = false
    this.pageOffset = C.pageOffset || 0
    this.seen = 0
    // מיקום: בלוק ושורה בגוף; בכל אזור – ביאור ושורה, וכמה ביאורים כבר עוגנו
    this.at = { b: 0, l: 0, lanes: lanes.map(() => ({ n: 0, l: 0, need: 0 })), floats: [] }
    this.parity = null
    this.across = false
    this.share = false // האזור העליון משאיר מקום לאזורים שמתחתיו
    this.low = BELOW_PART // כמה מהמקום האזורים התחתונים רשאים לקחת, כשהעליון משאיר להם מקום
    this.tilt = false // רוחב אחר לזוג, כשביאור לא נכנס בטור שלו
    this.inner = new Inner(lanes, C.full)
    if (C.grouped) this.inner.omit([...C.pairs.keys()].flatMap(i => [i, i + 1]))
    this.loose = false // מותרת שורה בודדת של פסקה
    this.section = true // העמוד הבא פותח מקטע ("עמוד ראשון שונה")
    this.met = null // מאיזה עמוד המשיך העימוד הקודם, ומאיזה עמוד כאן
    this.reused = resume ? resume.start(this) : 0
  }

  pending(at = this.at) {
    return at.floats.length > 0 || at.lanes.some(p => p.n < p.need)
  }
  /** מקום העמוד הבא בחיבור כולו */
  get pageAt() {
    return this.log.length + this.pageOffset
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
      const odd = (this.log.length + (this.C.firstPage || 1)) % 2 === 1,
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
      push = this.pushed(cut, body),
      side = this.side(cut, body, push)
    const page = {
      body,
      side,
      floats: cut.floats,
      floatHeight: this.floatHeight(cut.floats),
      areas: cut.notes.areas,
      bodyHeight: grown ? Math.max(cut.h, cut.text + grown) : cut.h,
      push,
      notesHeight: cut.notes.h,
      notesGap: this.C.gap,
      clipped: !!cut.clipped,
      // עמוד שכולו המשך של ביאורים: מתחילים בראש העמוד, והמקום הריק נשאר למטה
      atTop: !!this.C.full && !body.length && !cut.floats.length,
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
    const { vertical } = this.C
    if (cut.text == null) return 0
    if (vertical) return vertical.mode === 'justify' ? justifyPage(body, this.spareIn(cut), vertical) : 0
    if (!this.C.full || cut.nudged) return 0
    return stretchPage(body, this.spareIn(cut), this.lineHeight())
  }
  // הרווח הריק שמתחת לשורה האחרונה של הגוף
  spareIn(cut) {
    return cut.free + cut.h - cut.text - (cut.notes.areas.length ? this.C.spare : 0)
  }
  // "במרכז" ו"למטה" לגובה: בכמה הגוף יורד. גם בעמוד קצר, כמו ב־Word
  pushed(cut, body) {
    const part = { center: 0.5, bottom: 1 }[this.C.vertical?.mode]
    if (!part || cut.text == null || !body.length || body[0].pieces[0].block.node?.type.name === 'title_page') return 0
    return Math.max(0, this.spareIn(cut)) * part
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
    if (!cut?.run || cut.stop || !cut.run.units.some(u => this.items[u.b].keep)) return cut
    // הרווח יכול להיות גם בתוך הטורים: פסקה שמורה ממלאת טור אחד, והאחרים נשארים קצרים ממנו בהרבה
    const hole = c =>
        c.run ? holes(c.run.units, split(c.run.units, c.run.n, c.run.cols, c.run.height)) : { most: 0, mean: 0 },
      now = hole(cut)
    if (cut.free < tall && now.most < tall) return cut
    this.across = true
    const other = this.choose()
    if (other && other.free + hole(other).mean < cut.free + now.mean - tall / 2) return other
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
      last = l + 1 === it.lines.length,
      before = l || !index ? 0 : this.gapAbove(it, prev)
    return {
      b,
      l,
      h: line.h + (l ? 0 : it.padTop) + (last ? it.padBottom : 0),
      base: line.base + (l ? 0 : it.padTop),
      before,
      added: before && before - gapOf(it, prev),
      enter: l ? it.enter : 0,
      leave: last ? 0 : it.padBottom,
      forced: !l && !!it.colStart,
      // פסקה ראשונה אחרי כותרת: בלי שורה ריקה ביניהן (columns.js)
      tied: !l && !!prev?.heading,
      open: l
        ? !whole &&
          l >= Math.max(prev?.keepLines || 0, prev?.heading && !it.rows ? 2 : 0, it.glue || 0, it.rows?.least || 0)
        : !prev?.keepNext
    }
  }

  // הרווח שבין שתי פסקאות בטור; ברשת השורות – מעוגל
  gapAbove(it, prev) {
    const gap = gapOf(it, prev),
      pitch = this.pitch(it.band)
    if (!pitch || offGrid(prev, pitch) || offGrid(it, pitch)) return gap
    let above = this.heights.get(prev)
    if (above === undefined) this.heights.set(prev, (above = heightOf(prev)))
    return snap(gap, above, pitch)
  }
  // גובה השורה ברשת; 0 – בלי רשת
  pitch(band) {
    return this.C.pitches?.get(band) || 0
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
    const minimum = C.longBlocks && it.widow === true ? 2 : 1
    return n - l >= Math.max(minimum, C.widows) && l >= Math.max(minimum, C.orphans)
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
      if (!got && this.C.full) {
        // המשך ארוך של ביאור, שבטור רחב יותר משאיר מקום גם לשורות של הפנים
        this.loose = this.tilt = true
        got = this.best()
        this.loose = this.tilt = false
      }
      this.share = false
    }
    // עמוד שמתחיל בהמשך של ביאור ארוך, ובשורה הראשונה של הפנים אין מקום לכל הביאורים שלה
    if (!got) return this.C.full ? this.cutLine(Infinity) : null
    const { pick } = got,
      lineH = this.lineHeight()
    if (this.C.full && !pick.stop) {
      // נשאר רווח ריק: ניסיון שבו האזור העליון משאיר מקום לביאורים שמתחתיו, ואם צריך – גם עם שורה בודדת של פסקה.
      // שני ההיתרים יחד: שורה ראשונה של פסקה, שכל אחד מהביאורים שלה ארוך מהמקום, נכנסת רק כך
      for (const [share, loose, tilt, from] of [
        [true, false, false, 0.8],
        [false, true, false, LOOSE_FROM],
        [true, true, false, LOOSE_FROM],
        [true, false, true, LOOSE_FROM],
        [true, true, true, LOOSE_FROM]
      ]) {
        const bare = this.endsInHeading(got.pick)
        if (got.pick.free <= lineH * from && !bare) break
        // שורה בודדת של פסקה רק כשאין ברירה: רווח שמתחלק בין השורות והפסקאות בלי שייראה עדיף עליה
        if (loose && !bare && this.absorbed(got.pick)) continue
        const was = [this.share, this.loose, this.tilt]
        this.share ||= share
        this.loose ||= loose
        this.tilt ||= tilt
        const other = this.best()
        if (other && (other.pick.free < got.pick.free - 1 || (bare && !this.endsInHeading(other.pick)))) got = other
        else [this.share, this.loose, this.tilt] = was
      }
      this.share = this.loose = this.tilt = false
      if (got.pick.free > lineH * CUT_FROM) {
        const cut = this.cutLine(got.pick.free)
        if (cut) return cut
      }
      if (this.endsInHeading(got.pick)) {
        const cut = this.cutLine(Infinity)
        if (cut) return cut
        // הכותרת עוברת לעמוד שבו יש מקום לטקסט שלה, והעמוד הזה כולו המשך של ביאורים
        if (this.pending()) return null
      }
    }
    return this.nudge(this.levelled(this.even(got.pick, got.pool)), got.all)
  }

  // טורי גוף שנשארו לא ישרים: פסקה אחת מרוויחה או מפסידה שורה (respace.js)
  levelled(pick) {
    if (!this.C.respace || !this.C.align || !pick.run) return pick
    let now = this.unevenRuns(pick)
    while (now.length) {
      const better = this.respace(pick, now)
      if (!better) break
      pick = better.pick
      now = better.runs
    }
    return pick
  }
  unevenRuns(cut) {
    return this.bodyRuns(cut).filter(run => run.left >= 1)
  }
  // ניסיון אחד שהשאיר פחות רצפים לא ישרים, בלי להוריד טקסט מהעמוד. הפסקה החדשה נשארת ב־items
  respace(pick, runs) {
    const { items } = this,
      reach = c => [c.b, c.l ? items[c.b].lines[c.l - 1].to : 0],
      [b, to] = reach(pick)
    for (const run of runs)
      for (const { was, now } of respaced(run.pieces, this.C.measureOf(run.band))) {
        const at = items.indexOf(was, this.at.b)
        items[at] = now
        const got = this.best(),
          other = got && this.even(got.pick, got.pool)
        if (other) {
          const [b2, to2] = reach(other),
            left = (b2 > b || (b2 === b && to2 >= to)) && this.unevenRuns(other)
          if (left && left.length < runs.length) return { pick: other, runs: left }
        }
        items[at] = was
      }
    return null
  }

  // הרווח שנשאר מתחת לגוף כולו מתחלק בתוכו (stretched)
  absorbed(cut) {
    if (this.C.vertical || cut.text == null || cut.nudged) return false
    const spare = this.spareIn(cut)
    return spare <= 0 || spare <= stretchRoom(this.bodyRuns(cut), this.lineHeight())
  }

  // העמוד נגמר בכותרת, והטקסט שלה בעמוד הבא
  endsInHeading({ b, l, stop }) {
    return !stop && !l && b < this.items.length && !this.items[b].brk && !!this.before(b)?.heading
  }

  // עוד חלק של השורה הבאה, עד הציון שאין לו מקום
  cutLine(free) {
    this.share = this.loose = this.tilt = true
    // המקום שאחרי השורה האחרונה שנכנסת, גם אם אסור לסיים בו (אחרי כותרת)
    const { b, l } = this.cuts().at(-1) || this.at,
      it = this.items[b],
      measure = it && !it.brk && !it.float && this.C.measureOf(it.band)
    // ברווח גדול נמדדת השורה שנחתכת ולא הראשונה בעמוד: כותרת גבוהה ממנה, והחיתוך היה נדחה
    const lineH = this.lineHeight(),
      least = it?.lines?.[l] && free > lineH * LOOSE_FROM ? Math.min(lineH, it.lines[l].h) - FIT : lineH
    let got = null
    for (const part of measure ? partLines(it, l, measure, b === this.at.b ? this.at.l : 0) : []) {
      this.items[b] = part
      got = this.cuts().find(c => c.b === b && c.l === l + 1 && c.free < free - least)
      if (got) break
      this.items[b] = it
    }
    this.share = this.loose = this.tilt = false
    return got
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
      pitch = this.pitch(this.items[units[0].b].band),
      left = c => leftover(units, split(units, c.run.n, cols, c.run.height), pitch, this.C.align === 'more')
    if (pitch && this.C.full) {
      // ברשת: טורים שווים בלי מתיחה, אם מה שנשאר בעמוד מתחלק בין השורות בלי שייראה
      const same = c => !uneven(units, split(units, c.run.n, cols, c.run.height))
      if (same(pick)) return pick
      const other = pool.findLast(
        c =>
          c.run?.units === units &&
          c.run.n < n &&
          c.run.n > n - 2 * cols &&
          c.free <= rowRoom({ height: c.run.height, pitch }) &&
          same(c)
      )
      if (other) return other
    }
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
      const need = at.lanes.map(p => p.need),
        room = this.room(this.floats)
      // עמוד שכולו המשך: משאיר מקום להערות שהציון שלהן בהמשך הזה
      const shared = this.inner.any && this.placeAreas(need, room, false, true),
        notes = shared?.moved ? shared : this.place(need, room, false)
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
      extra = this.C.align ? stretch(units, ends, this.pitch(run.band), this.C.align === 'more') : []
    run.left = this.C.align ? leftover(units, ends, this.pitch(run.band), this.C.align === 'more') : 0
    const first = run.pieces[0],
      last = run.pieces.at(-1)
    run.top = first.from ? 0 : first.block.top - first.block.padTop
    run.bottom = last.to < last.block.lines.length ? 0 : last.block.bottom - last.block.padBottom
    run.height = height
    // טקסט בגובה שורה אחר: השורות ממילא לא עומדות זו מול זו, וריווח לפי הרשת היה מאריך את הטורים במידה שונה
    run.pitch = run.pieces.some(p => offGrid(p.block, this.pitch(run.band))) ? 0 : this.pitch(run.band)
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
            above: i === s ? 0 : u.before + (extra[c]?.para || 0) + (extra[c]?.rows?.get(i) || 0),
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
  side(cut, runs, push = 0) {
    if (this.C.margins) {
      const top = this.floatHeight(cut.floats).top + push
      return this.C.margins.place(this.pageAt, cut.notes.at, lane => this.anchors(runs, lane, top), this.C.height)
    }
    const i = this.lanes.findIndex(l => l.side),
      to = cut.notes.at[i]
    if (!to || to.n >= to.need) return null
    const anchors = this.anchors(runs, i, this.floatHeight(cut.floats).top + push),
      got = this.lanes[i].notesAt.place(this.pageAt, to, to.need, anchors, this.C.height)
    Object.assign(to, got.end)
    return got
  }
  // הגובה בעמוד של כל שורה שיש בה ציון של כותרת צד
  anchors(runs, lane, y) {
    const out = [],
      atTop = this.lanes[lane].notesAt?.atTop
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
            at = walk(p, at + p.above + (p.lead || 0) + (p.from ? p.block.enter : p.block.padTop)) + p.block.padBottom
        }
        y += run.top + run.height + run.bottom
      }
    }
    return out
  }

  // ---- האזור התחתון ----
  // הגובה שצריכים האזורים שמתחת לאזור i
  below(i, need, room, ends) {
    const { lanes, at } = this,
      { pairs, between } = this.C,
      rest = []
    for (let k = i + 1; k < lanes.length; k++) {
      const pair = pairs.get(k)
      if (pair) {
        const from = at.lanes.slice(k, k + 2),
          to = need.slice(k, k + 2)
        if (from.some((p, j) => p.n < to[j])) rest.push(most => fillPair(pair, from, to, most, true)?.h || 0)
        k++
      } else if (!lanes[k].side) {
        const due = this.inner.due(k, at.lanes[k], need[k], ends)
        if (at.lanes[k].n < due.need)
          rest.push(most => lanes[k].topAfter + (fillArea(due.lane, at.lanes[k], due.need, most)?.h || 0))
      }
    }
    return rest.reduce((a, height) => a + between + height((room * this.low) / rest.length), 0)
  }
  /** הביאורים עד need בכל אזור, בגובה room. strict – null אם ביאור חדש לא מתחיל כאן */
  place(need, room, strict) {
    const got =
      this.placeAreas(need, room, strict) ||
      (this.share ? this.placeAreas(need, room, strict, true) || this.lower(need, room, strict) : null)
    if (got || !this.tilt || !strict) return got
    for (const pair of [...this.C.pairs.values()].flatMap(tilted)) {
      const other = this.placeAreas(need, room, strict, true, pair)
      if (other) return other
    }
    return null
  }
  // המשך של ביאור באזור תחתון, שחייב להיגמר בעמוד הזה, גדול מהחלק שהאזור העליון משאיר לו: בלי יותר מקום בשבילו
  // השורה של הפנים לא נכנסת, ונשאר רווח ריק מעל הביאורים
  lower(need, room, strict) {
    this.low = BELOW_MOST
    try {
      return this.placeAreas(need, room, strict, true)
    } finally {
      this.low = BELOW_PART
    }
  }
  // כמה שורות מעבר לשתיים רוצים מהביאור החדש שלפני need (startLines)
  wanting(i, need) {
    return Math.max(0, (this.lanes[i].notes[need - 1]?.startLines || 2) - 2)
  }
  // share – כל אזור משאיר מקום לאלה שמתחתיו, גם כשהוא עצמו נמשך לעמוד הבא. slant – זוג אחד ברוחב אחר
  placeAreas(need, room, strict, share = false, slant = null) {
    const base = this.at.lanes,
      { pairs, between, gap, grouped } = this.C,
      out = { areas: [], h: 0, at: [], lines: Infinity, split: false, moved: false }
    let y = 0,
      paired = false
    // רושם מה נכנס מהאזור; false – העמוד לא יכול להיגמר כאן
    const take = (i, got, to = need[i]) => {
      const p = base[i],
        end = out.at[i]
      if (p.n >= to) return true
      if (got) {
        Object.assign(end, got.end)
        out.moved = true
      }
      if (end.n >= to) return true
      out.split = true
      if (!strict) return true
      // רק הביאור האחרון רשאי להמשיך בעמוד הבא, ורק אם התחיל כאן
      if (!got || end.n < to - 1 || !end.l) return false
      if (!(p.n === to - 1 && p.l)) out.lines = Math.min(out.lines, got.shown - this.wanting(i, to))
      return true
    }
    // מתחת לקבוצה או לזוג שנמשכים לעמוד הבא אין ביאורים אחרים
    const stopped = () => (paired || grouped) && out.split && !share
    for (let i = 0; i < this.lanes.length; i++) out.at.push({ ...base[i], need: need[i] })
    const placePair = (i, pair) => {
      const lead = y && between,
        start = y ? y + lead : gap,
        [at, to] = [base.slice(i, i + 2), need.slice(i, i + 2)]
      let most = room - start
      if (share) {
        // ההערות שבתחתית – לפי מה שהזוג מגיע אליו כשכל המקום שלו
        const all = this.inner.any && fillPair(pair, at, to, most, y > 0),
          ends = all ? out.at.map((p, k) => all.got[k - i]?.end || p) : need.map(n => ({ n, l: 0 }))
        most -= this.below(i + 1, need, room, ends)
      }
      const got = stopped() ? null : fillPair(pair, at, to, most, y > 0)
      if (got) {
        if (lead) got.bands[0] = { ...got.bands[0], lead }
        out.areas.push(...got.bands)
        y = start + got.h
      }
      return [0, 1].every(k => take(i + k, got?.got[k]))
    }
    for (let i = 0; i < this.lanes.length; i++) {
      const pair = pairs.get(i)
      if (pair) {
        if (!placePair(i, slant?.at === i ? slant : pair)) return null
        paired = true
        i++
        continue
      }
      if (this.lanes[i].side || base[i].n >= need[i]) continue
      const { lane, need: to, view } = this.inner.due(i, base[i], need[i], out.at)
      out.at[i].view = view
      if (base[i].n >= to) continue
      const lead = y && between,
        top = y ? lane.topAfter + lead : gap + lane.top,
        most = room - y - top - (share ? this.below(i, need, room, out.at) : 0),
        got = stopped() ? null : fillArea(lane, base[i], to, most, false, this.C.align)
      if (got) {
        out.areas.push({
          head: lane.head,
          lead,
          widths: Array(lane.cols).fill(1),
          cols: got.cols,
          spread: got.spread,
          gap: lane.gap ?? null,
          ruled: lane.ruled
        })
        y += top + got.h
      }
      if (!take(i, got, to)) return null
    }
    out.h = y
    return out
  }
}
