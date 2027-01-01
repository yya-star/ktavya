// חלק מ־FootLayout (פוצל מ־footlayout.js בלי שינוי): טורים בגוף, הנחת הביאורים באזור התחתון ובדיקת המסלולים.
// השיטות הועברו כמות שהן; FootLayout יורש מכאן.
import { MM } from '../../util.js'
import { Stream, elem, px, countLines } from './stream.js'
import { decorateRule, ruleStyle } from '../../doc/notelook.js'
import { relaxBreaks } from './lineends.js'
import { fillOpts, stretchBody, roomBelow, pairBelow, pairGap, alignPair } from './pagefill.js'

export const NOTE_LANES = ['right', 'left', 'bottom']
export const ALL_LANES = ['right', 'left', 'bottom', 'margin']
const LOOSE_FROM = 2.5 // בשורות של הגוף

export class FootLanes {
  // מדור אחד בלבד מימין או משמאל בעמוד: 'cols' – כותרת באמצע ושני טורים לרוחב העמוד (כמו משנה ברורה בלי ביאור הלכה);
  // 'wide' – הכותרת בצד שלו וטור אחד לרוחב העמוד. נקבע בתחילת כל עימוד (layout/adaptive.js)
  static solo = 'cols'

  // בגוף מעורב – הריצה האחרונה אם היא באותו מספר טורים, אחרת ריצה חדשה
  hostFor(c) {
    if (!this.mixed) return this.body
    let run = this.body.lastElementChild
    if (run && !run.classList.contains('flow-run')) run = null
    if (!run || +run.dataset.cols !== c) {
      run = elem('div', 'flow-run')
      run.dataset.cols = String(c)
      if (c > 1) {
        run.classList.add('flow-cols')
        Object.assign(run.style, this.colCss(c))
      }
      this.body.append(run)
    }
    return run
  }
  gap() {
    return +this.L.body?.colGap || 4
  }
  // קו בין הטורים (layout.body.colRule, או של המקטע)
  colCss(c) {
    return {
      columnCount: String(c),
      columnGap: this.gap() + 'mm',
      columnFill: 'balance',
      columnRule: this.L.body?.colRule ? '0.5pt solid #222' : ''
    }
  }
  colWidth(c) {
    return px((this.body.clientWidth - (c - 1) * this.gap() * MM) / c)
  }
  // הטורים של הבלוק (לרוחב בדיקת השורות)
  colsAt(bi) {
    return this.mixed ? (this.items[bi]?.end ? 1 : this.items[bi]?.cols || 1) : this.cols
  }

  static roomIn(host, limit) {
    return (
      host.getBoundingClientRect().top +
      limit -
      (host.lastElementChild?.getBoundingClientRect().bottom ?? host.getBoundingClientRect().top)
    )
  }

  // מספר הטורים הגדול ביותר בעמוד
  maxCols() {
    return Math.max(...this.pieces.map(p => this.colsAt(p.b)))
  }

  // ביאורים באזור התחתון: זוג ימין/שמאל (עם כותרות והרחבה), ואחריהם התחתון. כשהזוג נחתך ולא משאיר מקום למדור
  // שמתחתיו, הגוף היה נעצר לפני הציון של המדור הזה ונשאר רווח ריק – לכן הזוג מקבל רק את מה שמעליו. רק בניסיון השני (relaxed), כשבאמת נשאר רווח
  measureLane(stream, host, limit, ledger) {
    if (!this.metrics) return stream.consume(host, limit, ledger)
    const lane = this.noteLanes.find(k => this.lanes[k].records === stream.records) || 'other'
    const item = (this.metrics.lanes[lane] ||= { count: 0, ms: 0 })
    const start = performance.now()
    stream.consume(host, limit, ledger)
    item.count++
    item.ms += performance.now() - start
  }
  placeNotes(host, S, limit, led) {
    const bt = S.bottom
    if (!this.relaxed || !fillOpts.fill || !bt.pending || !(S.right.pending || S.left.pending))
      return this.placeLanes(host, S, limit, led)
    const at = led.length,
      from = Object.fromEntries(Object.entries(S).map(([k, s]) => [k, [s.i, s.k]])),
      had = host.childElementCount
    this.placeLanes(host, S, limit, led)
    if (!S.right.pending && !S.left.pending) return
    const below = roomBelow(this, bt, host, limit) + pairBelow(this.L)
    if (limit - below < 60) return
    led.length = at
    while (host.childElementCount > had) host.lastElementChild.remove()
    for (const k in S) [S[k].i, S[k].k] = from[k]
    this.placeLanes(host, S, limit, led, below + 1)
  }
  placeLanes(host, S, limit, led, below = 0) {
    const { right: r, left: l, bottom: bt } = S,
      L = this.L,
      flow = this.flow,
      roomIn = FootLanes.roomIn
    const between = pairGap(L),
      under = pairBelow(L)
    const spaced = row => {
      if (between != null) row.style.columnGap = px(between)
    }
    const fillIn = (streams, widths, kind, cap) => {
      const { row, hosts } = flow.band(host, widths, kind)
      if (kind === 'flow-pair') spaced(row)
      const at = led.length
      streams.forEach((st, i) => this.measureLane(st, hosts[i], cap, led))
      if (at === led.length) row.remove()
    }
    if ((r.pending || l.pending) && r.pending !== l.pending && FootLanes.solo === 'cols') {
      const id = r.pending ? 'x1' : 'x2',
        sc = this.sections.find(z => z.id === id),
        st = r.pending ? r : l
      let title = null
      if (sc?.showTitle && roomIn(host, limit) > 40) {
        title = flow.band(host, [1], 'flow-titles')
        title.hosts[0].textContent = sc.title
      }
      const before = led.length,
        room = roomIn(host, limit) - 1 - below
      if (room > 8) this.fillCols(host, st, 2, room, led)
      if (before === led.length && title) title.row.remove()
    } else if (r.pending || l.pending) {
      const names = ['x1', 'x2'].map((id, i) => {
        const sc = this.sections.find(z => z.id === id)
        return [r, l][i].pending && sc?.showTitle ? sc.title : ''
      })
      let title = null
      if ((names[0] || names[1]) && roomIn(host, limit) > 40) {
        title = flow.band(host, [1, 1], 'flow-titles')
        spaced(title.row)
        title.hosts.forEach((e, i) => (e.textContent = names[i] || ''))
      }
      const before = led.length,
        ratio = L.body.pairRatio || 0.5
      let cap = roomIn(host, limit) - 1 - below,
        joined = false
      if (cap > 8) {
        if (L.body.expand !== false && r.pending && l.pending) {
          const probe = flow.band(host, [ratio, 1 - ratio], 'flow-pair')
          spaced(probe.row)
          // גובה השורה בכל טור ('normal' – לפי גודל הגופן, כמו ב־countLines)
          const lineHs = [0, 0]
          const heights = [r, l].map((st, i) => {
            const trial = st.fork()
            this.measureLane(trial, probe.hosts[i], cap, [])
            const t = probe.hosts[i].querySelector('.flow-piece')?.firstElementChild
            if (t) {
              const cs = getComputedStyle(t)
              lineHs[i] = parseFloat(cs.lineHeight) || (parseFloat(cs.fontSize) || 16) * 1.2
            }
            return trial.pending ? Infinity : probe.hosts[i].getBoundingClientRect().height
          })
          probe.row.remove()
          // הביאור שממשיך לרוחב מלא מקבל עד שורה אחת נוספת בטור הצר, כדי שימשיך ישר לחלק הרחב
          // (בלי רצועה ריקה כשהשורות שלו לא מתאימות בדיוק לגובה הביאור שנגמר)
          const shorter = Math.min(...heights),
            lineH = lineHs[heights[0] <= heights[1] ? 1 : 0]
          // עם מרווח מתחת לקצר – שורות עד לפחות רובו, ובלי מרווח מספר השורות שהכי קרוב לגובה הקצר.
          // את ההפרש שנשאר סוגר alignPair
          joined = fillOpts.pair && shorter < cap
          if (shorter < cap)
            cap = Math.min(
              cap,
              shorter +
                (lineH > 0 && lineH < 40
                  ? under
                    ? under * 0.8 + lineH - 1
                    : fillOpts.pair
                      ? lineH / 2
                      : lineH - 1
                  : under)
            )
        }
        if (L.body.expand === false || (r.pending && l.pending)) {
          // הביאור הארוך ממשיך מיד מתחת לזוג, ולכן אין סיבה להעביר לשם שורה נוספת בגלל שורה בודדת
          const widows = Stream.widows
          if (joined) Stream.widows = 1
          fillIn([r, l], [ratio, 1 - ratio], 'flow-pair', cap)
          Stream.widows = widows
        }
        if (L.body.expand !== false && r.pending !== l.pending) {
          const room = roomIn(host, limit) - 1 - below
          if (room > 8) fillIn([r.pending ? r : l], [1], 'flow-wide', room)
        }
      }
      if (before === led.length && title) title.row.remove()
    }
    if ((below || (!r.pending && !l.pending)) && bt.pending) {
      const above = host.lastElementChild,
        lead = above ? under : 0,
        room = roomIn(host, limit) - 1 - lead
      if (room > 8) {
        if (this.bottomCols > 1) this.fillCols(host, bt, this.bottomCols, room, led)
        else fillIn([bt], [1], 'flow-bottom', room)
        const row = /** @type {HTMLElement} */ (host.lastElementChild)
        if (lead && row !== above) row.style.marginTop = px(lead)
      }
    }
    // העימוד הבסיסי: אזור לכל מדור, זה אחר זה – המפריד של המערכת (כמו בפריסת ההדפסה) והטורים של המדור
    const colsOf = id => Math.max(1, Math.min(3, +this.sections.find(z => 'b:' + z.id === id).columns || 1))
    this.bLanes.forEach((id, n) => {
      const st = S[id]
      if (!st.pending) return
      const sc = this.sections.find(z => 'b:' + z.id === id),
        cols = colsOf(id)
      const head = this.sectionHead(sc.systems[0])
      const put = after => {
        host.append(head)
        const before = led.length,
          room = roomIn(host, limit) - 1 - after
        if (room > 8) {
          if (cols > 1) this.fillCols(host, st, cols, room, led)
          else fillIn([st], [1], 'flow-bottom', room)
        }
        if (before === led.length) head.remove()
      }
      const at = led.length,
        from = [st.i, st.k],
        had = host.childElementCount
      put(0)
      const later =
        this.relaxed && fillOpts.fill && st.pending ? this.bLanes.slice(n + 1).filter(x => S[x].pending) : []
      if (!later.length) return
      while (host.childElementCount > had) host.lastElementChild.remove()
      host.append(head)
      const headH = head.getBoundingClientRect().height
      head.remove()
      const after = later.reduce(
        (a, x) => a + headH + 1 + roomBelow(this, S[x], host, limit / later.length, colsOf(x)),
        0
      )
      led.length = at
      ;[st.i, st.k] = from
      put(roomIn(host, limit) - after > 60 ? after : 0)
    })
  }
  // המפריד שמעל אזור של מדור – כמו בפריסת ההדפסה (pagewrite/render.js buildHead): הסגנון של המפריד, ושם המערכת על
  // הקו (אם אין למפריד טקסט משלו ולא כובו השמות)
  sectionHead(sysId) {
    const meta = this.flow.meta,
      sys = meta.systems.find(s => s.id === sysId),
      head = elem('div', 'pw-shead flow-shead'),
      sep = elem('div', 'pw-sep')
    sep.dataset.k = ruleStyle(meta, sysId)
    decorateRule(sep, sys)
    if (!sep.classList.contains('sep-label') && meta.settings?.pwTitles !== false && sys?.name) {
      sep.classList.add('sep-label')
      sep.replaceChildren(elem('i', ''), elem('span', 'sep-text', sys.name), elem('i', ''))
    }
    head.append(sep)
    return head
  }
  // טורים מאוזנים: הגובה הקטן ביותר שבו כל הביאורים הדרושים נכנסים בטורים; אם אין כזה – מילוי עד הגובה הפנוי
  fillCols(host, st, cols, cap, led) {
    const flow = this.flow
    const tryH = (h, commit) => {
      const { row, hosts } = flow.noteCols(host, cols)
      const stream = commit ? st : st.fork(),
        ledgerOut = commit ? led : [],
        at = ledgerOut.length
      for (const hst of hosts) {
        if (!stream.pending) break
        this.measureLane(stream, hst, h, ledgerOut)
      }
      const ok = !stream.pending
      if (!commit || at === ledgerOut.length) row.remove()
      return ok
    }
    if (!tryH(cap, false)) {
      tryH(cap, true)
      return
    }
    // ביאורים ברצף נמדדים בלי מטמון, ולכן במקום חיפוש בינארי: הגובה בטור אחד מחולק במספר הטורים, ומשם שורה אחר שורה
    if (st.records[st.i]?.runIn) {
      const { row, hosts } = flow.noteCols(host, cols)
      this.measureLane(st.fork(), hosts[0], cap * cols, [])
      const one = hosts[0].getBoundingClientRect().height,
        t = hosts[0].querySelector('.flow-note'),
        lineH = t ? parseFloat(getComputedStyle(t).lineHeight) || 16 : 16
      row.remove()
      let h = Math.min(cap, Math.ceil(one / cols))
      for (let n = 0; n < cols + 2 && h < cap && !tryH(h + 1, false); n++) h = Math.min(cap, h + lineH)
      tryH(Math.min(cap, Math.ceil(h) + 1), true)
      return
    }
    let lo = 0,
      hi = cap
    for (let n = 0; n < 9 && hi - lo > 2; n++) {
      const mid = (lo + hi) / 2
      if (tryH(mid, false)) hi = mid
      else lo = mid
    }
    tryH(Math.ceil(hi) + 1, true)
  }

  // רווח ריק נסגר בשורה בודדת רק בעמוד שיש בו ביאורים
  canLoosen() {
    return this.notes.children.length > 0
  }

  // כל ביאור שעוגן עד החיתוך הושלם, חוץ מהאחרון, שהתחיל בעמוד (שתי שורות לפחות); ביאור שנמשך מעמוד קודם התקדם
  lanesOk(S, need, root) {
    this.splitNote = false
    for (const lane of this.noteLanes) {
      const st = S[lane],
        n = need[lane],
        base = this.lanes[lane]
      // ביאור שנמשך מעמוד קודם חייב להתקדם
      if (base.k > 0 && base.i < n && st.i === base.i && st.k === base.k) return false
      if (n <= base.i) continue
      if (st.i >= n) continue
      // ביאור שהציון שלו בעמוד נמשך לעמוד הבא; בניסיון "השלמה" (whole) זה לא מתקבל
      this.splitNote = true
      if (this.whole) return false
      // כל ביאור מתחיל לפחות בשורה אחת בעמוד של הציון שלו, גם במילוי עמודים.
      // רק הביאור האחרון יכול להימשך לעמוד הבא, כדי שכל ביאור יתחיל בעמוד של הציון שלו
      if (st.i < n - 1) return false
      // הביאור האחרון שעוגן התחיל בעמוד? (בלי ביאור שהתחיל כבר בעמוד קודם)
      // מילוי עמוד: בניסיון השני הביאור האחרון רשאי להתחיל בשורה אחת (ולא בשתיים)
      if (st.k === 0) return false
      if (!(base.i === n - 1 && base.k > 0)) {
        const key = st.records[n - 1].key
        const els = [...root.querySelectorAll('.flow-piece')].filter(x => x.dataset.flowId === key)
        if (!els.length || els.reduce((a, x) => a + countLines(x), 0) < (this.relaxed ? 1 : 2)) return false
      }
    }
    return true
  }

  completeNotes(best, bestRes, stopAtBreak, relaxed) {
    this.whole = true
    const b = this.findCut()
    this.whole = false
    if (b.best) {
      const cut = this.adjustCut(b.best)
      const r = this.test(cut)
      if (r.ok && !this.splitNote && this.freeSpace() < this.lineH() * 1.5)
        return { best: cut, bestRes: r, stopAtBreak: b.stopAtBreak }
    }
    // חזרה לחיתוך המקורי, באותו מצב שבו הוא נמצא (גם במילוי עמוד)
    this.relaxed = !!relaxed
    this.roomy = relaxed?.roomy || null
    const back = this.test(best)
    this.relaxed = false
    this.roomy = null
    return { best, bestRes: back, stopAtBreak }
  }

  // converge – מהעימוד הקודם (adaptive.js Reuse.converge): log, pages, ledger, issues, מספר הרשומות, ו־lastG – הקבוצה
  // האחרונה שהשתנתה. מתכנסים רק כשהמיקום בגוף ובכל נתיב זהה, ואין בהמשך דבר מהקבוצות שהשתנו
  tryConverge(snap) {
    const C = this.converge,
      flow = this.flow,
      idx = flow.pages.length
    const old = C.log[idx]?.snap
    if (!old || this.hasFloats || snap.carry.length || old.carry.length || this.items.length !== C.items) return false
    if (old.cur.bi !== snap.cur.bi || old.cur.k !== snap.cur.k) return false
    for (const x of this.allLanes) {
      if (this.laneRecs[x].length !== C.lanes[x]) return false
      if (old.lanes[x][0] !== snap.lanes[x][0] || old.lanes[x][1] !== snap.lanes[x][1]) return false
      const r = this.laneRecs[x][snap.lanes[x][0]]
      if (r && r.gi <= C.lastG) return false
    }
    let j = snap.cur.bi
    while (j < this.items.length && this.items[j].gi == null) j++
    if (j < this.items.length && this.items[j].gi <= C.lastG) return false
    const ledShift = flow.ledger.length - old.ledger,
      issShift = this.issues.length - old.issues
    for (const p of C.pages.slice(idx)) {
      const c = p.cloneNode(true)
      c.querySelectorAll('.page-num-tag').forEach(t => t.remove())
      flow.pages.push(c)
    }
    flow.col = flow.stage
    flow.ledger.push(...C.ledger.slice(old.ledger))
    this.issues.push(...C.issues.slice(old.issues))
    for (const e of C.log.slice(idx))
      this.pageLog.push({
        snap: { ...e.snap, ledger: e.snap.ledger + ledShift, issues: e.snap.issues + issShift },
        dep: e.dep
      })
    this.converged = idx
    // העימוד הקודם היה חלקי – גם עכשיו (העמודים שאחריו לא חושבו)
    if (C.partial) this.partial = true
    return true
  }

  // בעימוד ארוך מפנים את הדפדפן כל כמה עשרות אלפיות שנייה (yieldTo), כדי שהכתיבה לא תיתקע,
  // ומפסיקים אם החיבור השתנה בינתיים (stale)
  async run() {
    const flow = this.flow
    let t0 = performance.now()
    if (this.resume) this.restore(this.resume)
    const startPages = flow.pages.length
    while (this.cur.bi < this.items.length || this.allLanes.some(x => this.lanes[x].pending) || this.carry.length) {
      const snap = this.snapshot()
      // התכנסות: העמוד מתחיל בדיוק כמו בעימוד הקודם, ומכאן הכל זהה – שאר העמודים משם
      if (this.converge && flow.pages.length > startPages && this.tryConverge(snap)) break
      // עימוד חלקי (until – מספר העמודים הנדרש): העמודים שאחריו לא מחושבים עכשיו
      if (this.until != null && flow.pages.length >= this.until) {
        this.partial = true
        break
      }
      if (this.yieldTo && performance.now() - t0 > 30) {
        await this.yieldTo()
        t0 = performance.now()
      }
      while (this.isBreak(this.cur.bi)) {
        if (this.items[this.cur.bi].parity) this.needParity = this.items[this.cur.bi].parity
        this.cur = { bi: this.cur.bi + 1, k: 0 }
      }
      this.startPage()
      // פרק שצריך להתחיל בעמוד אי־זוגי/זוגי – עמוד ריק לפניו
      if (this.needParity) {
        const odd = flow.chapterOdd,
          want = this.needParity
        this.needParity = null
        if (odd !== (want === 'odd')) {
          this.notes.remove()
          flow.page.classList.add('blank-page')
          this.pageLog.push({ snap, dep: this.depGi(snap.ledger) })
          continue
        }
      }
      const fl0 = this.hasFloats ? [[...this.pageFloats], [...this.deferred]] : null
      let { best, stopAtBreak } = this.findCut()
      if (best) best = this.adjustCut(best)
      if (this.hasFloats) this.keepFloats(best)
      let bestRes = best ? this.test(best) : null
      let relaxedBest = null // ההיתרים שבהם נמצא החיתוך, כשהוא מהניסיון השני
      // מילוי עמוד: נשאר רווח ריק בין הגוף לביאורים? ניסיון שני שבו הביאור האחרון רשאי להתחיל בשורה אחת
      // (לא "בעמוד הבא"), כדי שהגוף ימשיך עד הביאורים. מתקבל רק אם הוא ממלא יותר
      if (best && bestRes.ok && this.fillPage && !this.atEnd(best)) {
        const free = this.freeSpace()
        if (free > this.lineH() * 0.8) {
          const keep = {
            best,
            bestRes,
            stopAtBreak,
            fl: this.hasFloats ? [[...this.pageFloats], [...this.deferred]] : null
          }
          if (fl0) {
            this.pageFloats = [...fl0[0]]
            this.deferred = [...fl0[1]]
          }
          this.relaxed = true
          if (free > this.lineH() * LOOSE_FROM)
            this.roomy = { notes: this.notes.getBoundingClientRect().height + this.notesGap }
          let r2 = null,
            b2 = this.findCut()
          if (b2.best) {
            let adjusted = this.adjustCut(b2.best)
            if (this.hasFloats) this.keepFloats(adjusted)
            r2 = this.test(adjusted)
            // רווח שגם הפיזור לא יסגור – עדיפה שורה בודדת של פסקה בקצה העמוד
            if (
              r2.ok &&
              fillOpts.fill &&
              !this.hasFloats &&
              this.canLoosen() &&
              this.freeSpace() > this.lineH() * LOOSE_FROM
            ) {
              const was = this.freeSpace() // לפני adjustCut, שיכול לצייר את העמוד מחדש
              this.loose = true
              const loose = this.adjustCut(b2.best)
              this.loose = false
              const r3 = this.test(loose)
              if (r3.ok && this.freeSpace() < was - 1) {
                adjusted = loose
                r2 = r3
              } else r2 = this.test(adjusted)
            }
            if (r2.ok && this.freeSpace() < free - 1) {
              best = adjusted
              bestRes = r2
              stopAtBreak = b2.stopAtBreak
              relaxedBest = { roomy: this.roomy }
            } else r2 = null
          }
          this.relaxed = false
          this.roomy = null
          if (!r2) {
            best = keep.best
            stopAtBreak = keep.stopAtBreak
            if (keep.fl) {
              this.pageFloats = keep.fl[0]
              this.deferred = keep.fl[1]
            }
            bestRes = this.test(best)
          }
        }
      }
      // ביאור שהציון שלו בעמוד נחתך אחרי שתיים־שלוש שורות, והשאר עבר לעמוד הבא, כי הגוף מילא את העמוד:
      // ניסיון שבו הגוף קצר יותר וכל הביאורים של העמוד נשלמים בו. מתקבל רק אם לא נשאר רווח ריק
      // (ביאור ארוך מעמוד – נשאר כמו שהיה; בחיבור עם תמונות בראש/תחתית העמוד – כמו שהיה)
      if (best && bestRes.ok && this.splitNote && this.freeSpace && !this.hasFloats && !this.atEnd(best))
        ({ best, bestRes, stopAtBreak } = this.completeNotes(best, bestRes, stopAtBreak, relaxedBest))
      let led
      if (best && bestRes.ok) {
        led = bestRes.led
        this.commitLanes(bestRes.S)
      } else ({ best, led } = this.fallback(best))
      this.commitBody()
      let placed = 0
      if (this.hasFloats) {
        this.keepFloats(best)
        this.renderFloats()
        placed = this.commitFloats()
      }
      flow.ledger.push(...led)
      const last = this.atEnd(best),
        shown = this.notes.children.length > 0
      if (fillOpts.pair) alignPair(this.notes, pairBelow(this.L))
      if (fillOpts.fill && !last && !(this.hasFloats && this.fbot.children.length)) stretchBody(this)
      if (fillOpts.sides) relaxBreaks(flow.col)
      const before = flow.ledger.length
      this.placeMargin(best)
      // עמוד שיש בו רק הערות שוליים מתקדם גם הוא
      placed += flow.ledger.length - before
      if (this.hasFloats && this.fbot.children.length) {
        this.fbot.style.marginTop = 'auto'
        if (this.notes.children.length) this.notes.style.marginTop = px(this.notesGap)
      } else if (shown) {
        if (!last || fillOpts.short !== 'body') this.notes.style.marginTop = 'auto'
      } else this.notes.remove()
      this.advance(best, stopAtBreak, led, placed)
      this.pageLog.push({ snap, dep: this.depGi(snap.ledger) })
    }
  }
}
