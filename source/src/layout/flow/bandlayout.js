// ---- עימוד דף גמרא, שולחן ערוך וטקסט מקביל, עם הביאורים בתחתית העמוד ----
// הגוף זורם ברצף מעמוד לעמוד (לא קבוצה נפרדת לכל פסקה), והביאורים התחתונים (ציונים, הערות)
// יורדים כולם לאזור אחד בתחתית העמוד, כמו בתבנית רגילה ובמשנה ברורה.
//  • גמרא ושולחן ערוך: פירושי הצד זורמים בטורים משני צדי הגוף. כשפירוש נגמר הגוף מתרחב לתוך מקומו,
//    וכשהגוף נגמר הפירושים ממשיכים מתחתיו לרוחב העמוד. בגמרא הפירושים פותחים בשורות "כתר" מעל הגוף.
//  • מקביל: כל פסקה בשורה אחת עם הביאורים הימניים שלה (הנוסח המקביל), מסונכרנים לפי פסקה.
// כללי הבדיקה זהים ל־FootLayout: ביאור מתחיל בעמוד של העוגן שלו (שתי שורות לפחות) ומותר לו להמשיך בעמוד הבא.
import { InnerNotes } from './innernotes.js'
import { fillOpts, pairBelow } from './pagefill.js'
import { endShort, lastLinePart } from './lineends.js'
import { Stream, elem, px, countLines } from './stream.js'
import { measureIndent, typeset } from '../typography.js'
import { MM } from '../../util.js'

const NOTE_LANES = ['right', 'left', 'bottom']
const EMPTY = () => new Stream([])
// רוחב הטור של פירוש שלא הספיק להיכנס, ביחס לשני (sidesBelow). Infinity – לרוחב העמוד, והשני מתחתיו
const TILTS = [1.6, 2.6, 4, Infinity]
const LEAST_LINE = 1 / 3 // החלק הקטן ביותר של שורה שנחתכה באמצעה, כשבלעדיה נשאר רווח ריק

const lineOf = hosts =>
  Math.max(...hosts.map(h => parseFloat(getComputedStyle(h.querySelector('.flow-note') || h).lineHeight) || 16))

export class BandLayout extends InnerNotes {
  constructor(flow, groups, opts) {
    super(flow, groups, opts)
    this.template = opts.template
    this.giOf = new Map(this.items.filter(x => x.rec).map(x => [x.rec.key, x.gi]))
    this.startInner()
  }

  // שם המדור של פירוש צד, כשהוא מוצג (בשולחן ערוך; בגמרא הפירושים פותחים בכתר)
  nameOf(s, S) {
    if (!fillOpts.sides || this.template !== 'sa' || !s.pending) return ''
    const at = s === S.right ? ['right', 'inner'] : ['left', 'outer'],
      sec = this.sections.find(x => at.includes(x.position) && x.systems?.length)
    return sec?.showTitle ? sec.title || '' : ''
  }

  // המקום הריק נמדד עד סוף ההמשך של פירושי הצד, שמתחת לגוף
  freeSpace() {
    if (!fillOpts.fill) return super.freeSpace()
    const low = this.notes.children.length ? this.notes : this.body
    return this.colTop + this.g.ch - low.getBoundingClientRect().bottom
  }
  canLoosen() {
    return true
  }

  // הגוף של העמוד כזרם אחד, מהמיקום הנוכחי עד החיתוך (בלוק אחרון קטוע בחיתוך)
  bodyStream(cut) {
    const recs = [],
      cur = this.cur
    for (let b = cur.bi; b <= cut.bi && b < this.items.length; b++) {
      const it = this.items[b]
      if (it.break) continue
      const last = it.rec.ends.length - 1,
        to = b === cut.bi ? cut.e : last,
        from = b === cur.bi ? cur.k : 0
      if (to <= from) continue
      recs.push({
        key: it.rec.key,
        ends: it.rec.ends.slice(0, to + 1),
        render: it.rec.render,
        b,
        gi: it.gi,
        end: it.end,
        first: from
      })
    }
    const s = new Stream(recs)
    if (recs.length) s.k = recs[0].first
    return s
  }

  // תחתית הגוף המצויר בעמוד, לפי הגבהים הידועים (בלי מדידה חוזרת)
  room() {
    return this.colTop + this.g.ch - this.vTail
  }

  // הצדדים לפי השדרה: בעמוד שהשדרה שלו משמאל, הפנימי והחיצוני מתחלפים
  sides(S) {
    return this.L.page.mirror && !this.g.spineRight ? [S.left, S.right] : [S.right, S.left]
  }

  // רצועה של זרמים זה לצד זה, בגובה שבו הזרם הקצר נגמר
  band(streams, widths, kind, cap, led, balance = true) {
    const f = this.flow,
      top = this.vTail
    const { row, hosts } = f.band(this.body, widths, kind)
    const saved = streams.map(st => st.fork()),
      leds = streams.map(() => [])
    const wk = kind + '|' + widths.join(',') + '|' + this.g.cw + '|'
    const run = (st, i, c) => {
      st.consume(hosts[i], c, leds[i], Infinity, top, wk + i)
      return st.tail == null ? (hosts[i].lastElementChild?.getBoundingClientRect().bottom ?? top) : st.tail
    }
    const bottoms = streams.map((st, i) => {
      if (st.isBody) hosts[i].classList.add('lane-body')
      return run(st, i, !st.isBody && this.sideCap ? this.sideCap : cap)
    })
    if (balance && streams.length > 1) {
      // הרצועה נגמרת בגובה הזרם הקצר שהסתיים; זרמים שנמשכו מעבר לו מצוירים מחדש עד הגובה הזה
      let h = Math.min(...streams.map((st, i) => (st.pending ? Infinity : bottoms[i] - top)))
      // הזרם הארוך ממשיך עוד מעט בטור שלו, כדי שיהיה מרווח מתחת לקצר
      const below = kind === 'flow-pair' && h < Infinity ? pairBelow(this.L) : 0
      if (below) h = Math.min(cap, h + below + lineOf(hosts) * 0.8)
      if (h < Infinity)
        streams.forEach((st, i) => {
          if (bottoms[i] - top <= h + 0.5) return
          hosts[i].replaceChildren()
          st.i = saved[i].i
          st.k = saved[i].k
          leds[i] = []
          bottoms[i] = run(st, i, h)
        })
    }
    for (const l of leds) led.push(...l)
    if (!leds.some(l => l.length)) {
      row.remove()
      return false
    }
    this.vTail = Math.max(top, ...bottoms.map((b, i) => (leds[i].length ? b : top)))
    return true
  }

  // גמרא ושולחן ערוך: כתר, ואז פירושי הצד כטורים צפים משני צדי הגוף, והגוף זורם ביניהם.
  // הדפדפן עצמו שובר את שורות הגוף סביב הטורים, ולכן כשפירוש נגמר הגוף מתרחב בדיוק מהשורה הבאה
  // (בלי מדרגה של רצועה חדשה, בלי חיתוך מחדש של הפירוש ובלי שורות יתומות של פירוש מתחת לגוף).
  // כשהגוף של העמוד נגמר והפירושים ארוכים ממנו, הם נחתכים בגובה סוף הגוף וממשיכים מתחתיו ברוחב מלא.
  around(B, S, led) {
    const L = this.L,
      [s0, s1] = this.sides(S),
      ratio = L.body.sideWidth || 0.26
    if (this.template === 'gemara' && B.pending && s0.pending && s1.pending) {
      const lines = L.body.crownLines ?? 4
      if (lines > 0) {
        const h = this.flow.band(this.body, [1, 1], 'flow-crown'),
          before = led.length
        const cap = this.room() + h.row.getBoundingClientRect().height - 30
        ;[s0, s1].forEach((s, i) => s.consume(h.hosts[i], cap, led, lines, null, 'crown|' + this.g.cw + '|' + i))
        if (before === led.length) h.row.remove()
        else this.vTail = h.row.getBoundingClientRect().bottom
      }
    }
    if (!B.pending) return
    const top = this.vTail,
      cap = this.room() - 1
    if (cap < 14) return
    const gap = 3 * MM,
      sw = Math.round(Math.max(40, (this.g.cw - 2 * gap) * Math.min(0.42, ratio)))
    const box = elem('div', 'flow-wrap')
    this.body.append(box)
    const sides = []
    ;[s0, s1].forEach((s, i) => {
      if (!s.pending) return
      const f = elem('div', 'flow-side ' + (i ? 'side-b' : 'side-a'))
      f.style.width = px(sw)
      box.append(f)
      const name = this.nameOf(s, S)
      let host = f,
        th = 0
      if (name) {
        const t = elem('div', 'flow-side-title')
        t.textContent = name
        host = elem('div', 'flow-side-text')
        f.append(t, host)
        th = host.getBoundingClientRect().top - top
      }
      const x = { s, f, host, th, i, save: s.fork(), l: [], wk: 'wrap|' + sw + '|' + i }
      s.consume(host, cap - th, x.l, Infinity, top + th, x.wk)
      if (!x.l.length) {
        f.remove()
        return
      }
      sides.push(x)
    })
    // הגוף: בלי מטמון גבהים, כי רוחב השורות תלוי בטורים הצפים
    const bl = [],
      c = Stream.cache
    Stream.cache = null
    try {
      B.consume(box, cap, bl, Infinity, top)
    } finally {
      Stream.cache = c
    }
    const pcs = [...box.children].filter(x => x.classList.contains('flow-piece'))
    if (!B.pending && pcs.length && sides.length) {
      const yb = pcs.at(-1).getBoundingClientRect().bottom
      const lh = Math.max(
        ...sides.map(x => parseFloat(getComputedStyle(x.f.querySelector('.flow-note') || x.f).lineHeight) || 16)
      )
      const over = sides.map(x => x.f.getBoundingClientRect().bottom - yb)
      // פירוש שגולש מעט (עד 4 שורות) נשאר בטור שלו; גלישה גדולה ממשיכה מתחת לגוף ברוחב מלא
      // ובלי מקום מתחת לגוף (פחות מ־5 שורות) – אין טעם בשורה רחבה אחת; הפירוש ממשיך בטור שלו
      if (Math.max(...over) > 4 * lh + 1 && this.colTop + this.g.ch - yb > 5 * lh)
        sides.forEach((x, j) => {
          if (over[j] <= 1) return
          x.host.replaceChildren()
          x.s.i = x.save.i
          x.s.k = x.save.k
          x.l = []
          x.s.consume(x.host, yb - top - x.th, x.l, Infinity, top + x.th, x.wk)
          if (!x.l.length) x.host.previousElementSibling?.remove()
          x.f.style.minHeight = px(yb - top)
        })
    }
    for (const x of sides) led.push(...x.l)
    led.push(...bl)
    if (!box.children.length) {
      box.remove()
      return
    }
    this.vTail = Math.max(top, box.getBoundingClientRect().bottom)
  }

  // הפירושים שנשארו ממשיכים מתחת לגוף: זוג מאוזן, ואז הארוך לרוחב מלא
  sidesBelow(S, limit, led) {
    const [s0, s1] = this.sides(S)
    const top = () => this.vTail
    const end = this.colTop + limit
    // מתחת לגוף: לא פותחים המשך רחב של פירוש בפחות משלוש שורות
    const min = this.body.querySelector('.flow-wrap .flow-piece') ? 48 : 14
    if ((s0.pending || s1.pending) && end - top() > min + 40 && !this.body.querySelector('.flow-side-title'))
      this.titleBelow([s0, s1].filter(s => s.pending).map(s => this.nameOf(s, S)))
    const late = this.tilt && S[this.tilt.lane],
      stacked = this.tilt?.by === Infinity
    if (!stacked && s0.pending && s1.pending && end - top() > min)
      this.band([s0, s1], this.pairWidths(s0, S), 'flow-pair', end - top() - 1, led)
    for (const s of stacked ? [late, late === s0 ? s1 : s0] : [s0, s1])
      if (s.pending && end - top() > min) {
        // פירוש שבא אחרי פירוש אחר לרוחב העמוד – עם השם שלו, כי ההתחלה שלו בטור שבצד
        if (stacked && s !== late && end - top() > min + 40) this.titleBelow([this.nameOf(s, S)])
        this.band([s], [1], 'flow-wide', end - top() - 1, led, false)
      }
  }

  // חצי עמוד לכל פירוש; בעמוד שנשאר קצר – יותר לזה שההערות שלו לא נכנסו (tilt)
  pairWidths(s0, S) {
    if (!this.tilt) return [1, 1]
    return s0 === S[this.tilt.lane] ? [this.tilt.by, 1] : [1, this.tilt.by]
  }
  // הפירוש היחיד שההערה האחרונה שלו לא התחילה בעמוד
  behind(S, need) {
    const late = ['right', 'left'].filter(l => S[l].i < need[l] - 1 || (S[l].i < need[l] && !S[l].k))
    return late.length === 1 ? late[0] : null
  }

  // עמוד של המשך בלבד: שמות המדורים מעל ההמשך
  titleBelow(names) {
    if (!names.some(Boolean)) return
    const { row, hosts } = this.flow.band(this.body, Array(names.length).fill(1), 'flow-titles')
    hosts.forEach((h, i) => (h.textContent = names[i]))
    this.vTail = row.getBoundingClientRect().bottom
  }

  // מקביל: כל פסקה עם הביאורים הימניים שלה בשורה אחת
  parallel(B, S, led) {
    const rightLane = S.right,
      all = rightLane.stop,
      recs = this.laneRecs.right
    while (B.pending) {
      const cap = this.room() - 1
      if (cap < 14) break
      const rec = B.records[B.i],
        stop = B.stop
      B.stop = B.i + 1
      let rightStop = 0
      while (rightStop < recs.length && recs[rightStop].gi <= rec.gi) rightStop++
      rightLane.stop = Math.min(all, rightStop)
      // הפסקה שנחתכת: הביאורים שמולה לא לוקחים את המקום של אלה שבתחתית
      if (this.roomy && B.i === B.records.length - 1) this.sideCap = Math.max(20, cap - this.roomy.notes)
      const done = this.band([B, rightLane], [1, 1], 'flow-parallel', cap, led, false)
      this.sideCap = null
      B.stop = stop
      if (!done || B.i < B.records.indexOf(rec) + 1 || rightLane.pending) break
    }
    rightLane.stop = all
    // בסוף החיבור לא נשאר גוף, אבל נוסח מקביל שנמשך מהעמוד הקודם ממשיך בטור שלו
    if (!B.records.length && rightLane.pending) {
      const cap = this.room() - 1
      if (cap >= 14) this.band([EMPTY(), rightLane], [1, 1], 'flow-parallel', cap, led, false)
    }
  }

  test(cut, { force = false } = {}) {
    const memo = this.memo
    if (memo && memo.bi === cut.bi && memo.e === cut.e && memo.force === force && memo.page === this.body)
      return memo.res
    this.tilt = null
    this.late = null
    let res = this._test(cut, { force })
    if (this.relaxed && fillOpts.fill && this.late)
      for (const by of TILTS) {
        this.tilt = { lane: this.late, by }
        res = this._test(cut, { force })
        if (res.ok) break
      }
    this.memo = { bi: cut.bi, e: cut.e, force, page: this.body, res }
    return res
  }
  _test(cut, { force = false } = {}) {
    const { g, colTop, body, notes } = this
    body.replaceChildren()
    notes.replaceChildren()
    notes.style.marginTop = '0'
    this.vTail = colTop
    const endOff = this.endOffset(cut),
      S = {},
      need = {}
    for (const lane of NOTE_LANES) {
      S[lane] = this.lanes[lane].fork()
      need[lane] = this.stopFor(lane, cut.bi, endOff)
      S[lane].stop = need[lane]
    }
    // במקביל הנוסח המקביל של פסקה מוצג לצידה כולו, גם אם העוגן שלו נמצא בהמשך הפסקה (בעמוד הבא)
    if (this.template === 'parallel' && cut.bi < this.items.length && !this.items[cut.bi].break) {
      const gi = this.items[cut.bi].gi,
        recs = this.laneRecs.right
      let rightStop = need.right
      while (rightStop < recs.length && recs[rightStop].gi <= gi) rightStop++
      S.right.stop = rightStop
      // נשאר רווח גדול: די בביאורים שהציון שלהם כבר בעמוד, והשאר ממשיכים מול המשך הפסקה בעמוד הבא
      if (!this.roomy) need.right = rightStop
    }
    const B = this.bodyStream(cut),
      led = []
    B.isBody = true
    if (this.template === 'parallel') this.parallel(B, S, led)
    else this.around(B, S, led)
    this.pieces = [...body.querySelectorAll('.flow-piece')]
      .filter(x => this.giOf.has(x.dataset.flowId))
      .map(el => ({ it: { gi: this.giOf.get(el.dataset.flowId) }, el }))
    this.reach = B.pending ? { b: B.records[B.i].b, k: B.k } : null
    if (B.pending && !force) return { ok: false }
    if (this.vTail - colTop > g.ch + 0.5) return { ok: false }
    if (this.inner && this.template !== 'parallel') {
      this.placeInner(S, need, led)
      return this.verdict(S, need, led, force)
    }
    // ביאורים תחתונים (ובמקביל גם השמאליים) בתחתית העמוד
    const bottom = { right: EMPTY(), left: this.template === 'parallel' ? S.left : EMPTY(), bottom: S.bottom }
    if (bottom.left.pending || bottom.bottom.pending) {
      notes.style.marginTop = px(body.children.length ? this.notesGap : 0)
      const limit = colTop + g.ch - notes.getBoundingClientRect().top
      if (limit >= 12) this.placeNotes(notes, bottom, limit, led)
    }
    if (this.template !== 'parallel' && (S.right.pending || S.left.pending)) {
      const used = notes.children.length ? notes.getBoundingClientRect().height + this.notesGap : 0
      this.sidesBelow(S, g.ch - used, led)
    }
    return this.verdict(S, need, led, force)
  }
  verdict(S, need, led, force) {
    if (force || this.lanesOk(S, need, this.flow.col)) return { ok: true, S, led }
    if (!this.tilt && this.template !== 'parallel') this.late = this.behind(S, need)
    return { ok: false }
  }

  // הגוף נרשם כבר ב־test
  commitBody() {
    if (fillOpts.fill) endShort(this.pieces.at(-1)?.el.firstElementChild)
  }

  // כמו ב־FootLayout, אבל החיפוש בתוך הבלוק מתחיל מהמקום שבו הגוף נעצר בניסיון הבלוק השלם,
  // ומשם מתקדם בצעדים (גלישה) לפני החיפוש הבינארי – הרבה פחות ניסיונות לעמוד
  findCut() {
    const cur = this.cur,
      items = this.items
    let end = cur.bi
    while (end < items.length && !items[end].break) end++
    // הבלוק השלם האחרון שנכנס: גלישה בצעדים כפולים ואז חיפוש בינארי (פסקאות קצרות רבות בעמוד)
    const full = b => this.test({ bi: b, e: this.lastEnd(b) }).ok
    let good = cur.bi - 1,
      bad = end,
      step = 1,
      probe = cur.bi
    while (probe < bad && full(probe)) {
      good = probe
      probe = good + step
      step *= 2
    }
    if (probe < bad) bad = probe
    while (good + 1 < bad) {
      const mid = (good + 1 + bad) >> 1
      if (full(mid)) good = mid
      else bad = mid
    }
    let best = good >= cur.bi ? { bi: good, e: this.lastEnd(good) } : null
    const stopAtBreak = good === end - 1 && end < items.length
    const splitBlock = good + 1
    if (splitBlock < end) {
      // החיתוך בתוך הבלוק הראשון שאינו נכנס: מתחילים מהמקום שבו הגוף נעצר
      this.test({ bi: splitBlock, e: this.lastEnd(splitBlock) })
      let lo = (splitBlock === cur.bi ? cur.k : 0) + 1,
        hi = this.lastEnd(splitBlock) - 1
      const reach = this.reach
      const guess =
        reach && reach.b === splitBlock
          ? Math.max(lo, Math.min(hi, reach.k))
          : reach && reach.b < splitBlock
            ? lo
            : Math.floor((lo + hi) / 2)
      if (lo <= hi) {
        const ok = e => this.test({ bi: splitBlock, e }).ok
        let found = null,
          no = hi + 1,
          stride = 4
        if (ok(guess)) {
          found = guess
          let tryEnd = guess + stride
          while (tryEnd < no && ok(tryEnd)) {
            found = tryEnd
            stride *= 2
            tryEnd = found + stride
          }
          no = Math.min(no, tryEnd)
        } else {
          no = guess
          let tryEnd = guess - stride
          while (tryEnd >= lo && !ok(tryEnd)) {
            no = tryEnd
            stride *= 2
            tryEnd = no - stride
          }
          if (tryEnd >= lo) found = tryEnd
        }
        let a = found == null ? lo : found + 1,
          z = no - 1
        while (a <= z) {
          const mid = (a + z) >> 1
          if (ok(mid)) {
            found = mid
            a = mid + 1
          } else z = mid - 1
        }
        if (found != null) best = { bi: splitBlock, e: found }
      }
    }
    return { best, stopAtBreak }
  }

  // חיתוך באמצע שורה (בגלל עוגן): חוזרים לסוף השורה השלמה; כותרת לא נשארת לבד בתחתית
  adjustCut(best) {
    const { items, cur } = this
    const it = items[best.bi],
      last = it.rec.ends.length - 1,
      start = best.bi === cur.bi ? cur.k : 0
    // הציון של ביאור ארוך באמצע השורה הבאה, ואין לו מקום בעמוד: עדיפה שורה חתוכה מרווח של חצי עמוד
    if (this.loose && best.e < last && best.e > start && this.test(best).ok) {
      const el = this.pieces.at(-1)?.el.firstElementChild
      if (el && lastLinePart(el) >= LEAST_LINE) return best
    }
    if (best.e < last && best.e > start && this.test(best).ok) {
      // בודקים בקטע האחרון של הבלוק, ברוחב הנתיב שלו, אם המילה הבאה הייתה נכנסת לאותה שורה
      const pc = this.pieces.filter(p => p.el.dataset.flowId === it.rec.key).at(-1)
      if (pc) {
        const ends = it.rec.ends,
          a = ends.indexOf(+pc.el.dataset.from)
        // הקטע נמדד במקומו, כי ליד טור צף רוחב השורות משתנה
        const lines = z => {
          const f = it.rec.render(ends[a], ends[z])
          pc.el.replaceWith(f)
          typeset(f)
          const n = countLines(f)
          f.replaceWith(pc.el)
          return n
        }
        const here = lines(best.e)
        if (a >= 0 && a < best.e && lines(best.e + 1) === here) {
          let lo = a + 1,
            hi = best.e - 1,
            ok = null
          while (lo <= hi) {
            const mid = (lo + hi) >> 1
            if (lines(mid) < here) {
              ok = mid
              lo = mid + 1
            } else hi = mid - 1
          }
          if (ok != null) best = { bi: best.bi, e: ok }
          else if (a === start && start === 0 && best.bi > cur.bi)
            best = { bi: best.bi - 1, e: this.lastEnd(best.bi - 1) }
          else if (a > start) best = { bi: best.bi, e: a }
        }
      }
    }
    if (best.bi > cur.bi && items[best.bi].heading && best.e === this.lastEnd(best.bi)) {
      const nxt = best.bi + 1
      // שרשרת כותרות – חוזרים אחורה עד לפני הראשונה שבהן, בלי לרוקן את העמוד
      if (nxt < items.length && !items[nxt].break) {
        let b = best.bi
        while (b - 1 > cur.bi && items[b - 1].heading) b--
        best = { bi: b - 1, e: this.lastEnd(b - 1) }
      }
    }
    return best
  }

  // אין חיתוך תקין: עמוד של המשך ביאורים בלבד, ואם גם זה לא – קטע אחד בכפייה עם דיווח
  fallback() {
    const { items, cur } = this
    const empty = { bi: cur.bi, e: cur.bi < items.length && !items[cur.bi].break ? cur.k : 0 }
    let res = this.test(empty)
    if (res.ok && res.led.length) {
      this.commitLanes(res.S)
      return { best: empty, led: res.led }
    }
    if (cur.bi >= items.length) {
      res = this.test(empty, { force: true })
      // הטקסט והפירושים נגמרו, ונשארו רק הערות שוליים: עמוד נוסף בשבילן (placeMargin)
      if (!res.led.length && !this.lanes.margin.pending) throw Error('ביאור אינו נכנס לעמוד במידות שנבחרו')
      this.commitLanes(res.S)
      return { best: empty, led: res.led }
    }
    const best = { bi: cur.bi, e: Math.min(this.lastEnd(cur.bi), cur.k + 1) }
    res = this.test(best, { force: true })
    if (!res.led.length)
      throw Error('קטע אינו נכנס לעמוד במידות שנבחרו. הגדילו את העמוד או הקטינו את הטבלה, התמונה או הגופן.')
    this.commitLanes(res.S)
    this.issues.push({ kind: 'clip', page: this.flow.pageIndex - 1, msg: 'קטע או ביאור גדולים מדי לעמוד' })
    // רק מה שצויר בפועל מהגוף נחשב
    const drawn = res.led.filter(x => x[0] === items[cur.bi].rec.key).reduce((a, x) => Math.max(a, x[2]), 0)
    const e = items[cur.bi].rec.ends.findIndex(v => v === drawn)
    return { best: { bi: cur.bi, e: e > cur.k ? e : cur.k }, led: res.led }
  }
}
