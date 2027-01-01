// ---- עימוד "גוף למעלה, ביאורים למטה" (משנה ברורה ותבנית רגילה) ----
// בכל עמוד הגוף ממלא את החלק העליון ברצף, וכל הביאורים שעוגניהם בעמוד יורדים לאזור אחד בתחתית.
// ביאור חייב להתחיל בעמוד של העוגן שלו, ומותר לו להמשיך בעמוד הבא. גוף שבא אחרי הביאורים עובר לעמוד הבא.
import { measureIndent, typeset } from '../typography.js'
import { MM } from '../../util.js'
import { Stream, elem, px, countLines } from './stream.js'
import { FootLanes, NOTE_LANES } from './footlanes.js'
import { lastLinePart } from './lineends.js'
import { noteSystem, sideConf } from '../../doc/notelook.js'

const FULL_LINE = 0.7 // שורה שנחתכה לפני ציון וממלאת לפחות חלק כזה מהרוחב נמתחת עד הקצה

export class FootLayout extends FootLanes {
  static longChains = true
  constructor(
    flow,
    groups,
    { L, sections, issues, cols = 1, yieldTo = null, resume = null, until = null, converge = null }
  ) {
    super()
    Object.assign(this, { flow, L, sections, issues, cols, yieldTo, resume, until, converge })
    this.pageLog = [] // מצב הזרימה בתחילת כל עמוד, לעימוד חוזר מהעמוד שהשתנה
    this.items = [] // רצף הגוף: {rec,gi,heading} / {break:true} / ביאורי סוף {end:true}
    // העימוד הבסיסי: אזור תחתון לכל מדור ('b:' + המזהה), אחרי הזוג ואחרי התחתון המשותף
    this.bLanes = L.body.laneBySection
      ? sections.filter(s => s.position === 'bottom' && s.systems?.length).map(s => 'b:' + s.id)
      : []
    this.noteLanes = [...NOTE_LANES, ...this.bLanes]
    this.allLanes = [...this.noteLanes, 'margin']
    this.laneRecs = Object.fromEntries(this.allLanes.map(x => [x, []]))
    groups.forEach((gr, gi) => {
      if (gr.break) {
        this.items.push(gr.parity ? { break: true, parity: gr.parity } : { break: true })
        return
      }
      if (gr.body.length)
        this.items.push({
          rec: gr.body[0],
          gi,
          heading: gr.heading,
          float: gr.pageFloat,
          keep: gr.keep,
          keepNext: gr.keepNext,
          nudge: gr.nudge,
          widow: gr.widow,
          cols: gr.cols || cols
        })
      else for (const r of gr.bottom) this.items.push({ rec: r, gi, end: true })
      if (gr.body.length) for (const lane of this.allLanes) for (const r of gr[lane] || []) this.laneRecs[lane].push(r)
    })
    this.lanes = Object.fromEntries(this.allLanes.map(x => [x, new Stream(this.laneRecs[x])]))
    this.widows = Math.max(1, L.widows || 2)
    this.orphans = Math.max(1, L.orphans || 2)
    this.notesGap = (L.notesGap ?? 3) * MM
    this.cur = { bi: 0, k: 0 } // מיקום הגוף: בלוק וחיתוך
    this.body = null
    this.notes = null
    this.pieces = []
    this.colTop = 0
    // תמונות בראש העמוד או בתחתיתו: pageFloats בעמוד הנוכחי, deferred נדחו לעמוד הבא, carry נדחו מעמוד קודם
    this.hasFloats = this.items.some(x => x.float)
    // טורים מעורבים בגוף (מקטע רציף / סגנון עם טורים): כל רצף בלוקים באותו מספר טורים ב׳ריצה׳ משלו בתוך הגוף
    this.mixed = this.items.some(x => x.rec && !x.end && x.cols !== cols)
    this.fillPage = L.fillPage !== false
    this.relaxed = false
    this.roomy = null // נשאר בעמוד רווח גדול; notes – הגובה של הביאורים שבתחתיתו
    this.loose = false // שורה בודדת של פסקה מותרת בקצה העמוד
    // whole – ניסיון שבו כל ביאור שהציון שלו בעמוד נשלם בו; splitNote – בבדיקה האחרונה ביאור נמשך לעמוד הבא
    this.whole = false
    this.splitNote = false
    this.pageFloats = []
    this.deferred = []
    this.carry = []
    this.floatKey = null
    // בעימוד רגיל – ביאורי התחתית בכמה טורים מאוזנים (ספר קלאסי)
    this.bottomCols =
      L.template === 'regular'
        ? Math.max(
            1,
            Math.min(3, ...sections.filter(s => s.position === 'bottom' && s.systems?.length).map(s => +s.columns || 1))
          )
        : 1
  }

  get g() {
    return this.flow.g
  }
  lastEnd(b) {
    return this.items[b].rec.ends.length - 1
  }
  isBreak(b) {
    return b < this.items.length && this.items[b].break
  }
  endOffset(cut) {
    return cut.bi < this.items.length && !this.items[cut.bi].break ? this.items[cut.bi].rec.ends[cut.e] : 0
  }
  forkLanes() {
    return Object.fromEntries(this.noteLanes.map(x => [x, this.lanes[x].fork()]))
  }
  commitLanes(S) {
    for (const lane in S) {
      this.lanes[lane].i = S[lane].i
      this.lanes[lane].k = S[lane].k
    }
  }

  // כמה ביאורים בנתיב עוגנו עד נקודת החיתוך
  stopFor(lane, bi, endOff) {
    const recs = this.laneRecs[lane]
    let anchored = 0
    const cutGi = bi < this.items.length && !this.items[bi].break ? this.items[bi].gi : Infinity
    while (anchored < recs.length) {
      const rec = recs[anchored]
      if (rec.gi < cutGi || (rec.gi === cutGi && rec.off < endOff)) anchored++
      else break
    }
    return anchored
  }

  bodyPieces(cut) {
    const out = [],
      cur = this.cur
    for (let b = cur.bi; b <= cut.bi && b < this.items.length; b++) {
      const it = this.items[b]
      if (it.break || it.float) continue
      const from = b === cur.bi ? cur.k : 0,
        last = it.rec.ends.length - 1,
        to = b === cut.bi ? cut.e : last
      if (to > from) out.push({ b, it, from, to, full: to === last })
    }
    return out
  }

  // מצייר את הגוף עד החיתוך, עם שימוש חוזר בקטעים שכבר צוירו
  renderBody(cut) {
    const want = this.bodyPieces(cut)
    let same = 0,
      pieces = this.pieces
    while (
      same < want.length &&
      same < pieces.length &&
      pieces[same].b === want[same].b &&
      pieces[same].from === want[same].from &&
      pieces[same].to === want[same].to
    )
      same++
    for (const p of pieces.slice(same)) p.el.remove()
    if (this.mixed)
      for (const r of [...this.body.querySelectorAll(':scope > .flow-run')]) if (!r.children.length) r.remove()
    pieces = this.pieces = pieces.slice(0, same)
    for (const w of want.slice(same)) {
      const it = w.it,
        el = it.rec.render(it.rec.ends[w.from], it.rec.ends[w.to])
      if (it.end) el.classList.add('flow-end')
      const cols = this.colsAt(w.b)
      // כותרת בגוף בטורים – לרוחב כל הטורים; בעימוד הבסיסי (doc/basiclayout.js) כמו בפריסת ההדפסה: בטור, ולרוחב
      // מלא רק כשהסגנון שלה בטור אחד (ואז colsAt כבר 1)
      if (it.heading && cols > 1 && !this.L.body.headInCols) el.classList.add('flow-span')
      this.hostFor(cols).append(el)
      typeset(el)
      pieces.push({ ...w, el })
    }
    return pieces
  }

  // תמונות העמוד: קודם אלה שנדחו מעמוד קודם, ואחריהן אלה שעוגנו בעמוד
  renderFloats() {
    const list = [...this.carry, ...this.pageFloats],
      key = list.join(',')
    if (key === this.floatKey) return
    this.floatKey = key
    this.ftop.replaceChildren()
    this.fbot.replaceChildren()
    for (const i of list) {
      const r = this.items[i].rec
      ;(this.items[i].float === 'bottom' ? this.fbot : this.ftop).append(r.render(r.ends[0], r.ends.at(-1)))
    }
  }
  // רק תמונות שהחיתוך עבר אותן שייכות לעמוד (או נדחו ממנו); השאר ייבדקו שוב בעמוד הבא
  keepFloats(best) {
    const done = i => best && (i < best.bi || (i === best.bi && best.e >= this.lastEnd(i)))
    this.pageFloats = this.pageFloats.filter(done)
    this.deferred = this.deferred.filter(done)
  }
  commitFloats() {
    const list = [...this.carry, ...this.pageFloats]
    for (const i of list) {
      const r = this.items[i].rec
      this.flow.ledger.push([r.key, r.ends[0], r.ends.at(-1)])
    }
    this.carry = this.deferred
    this.deferred = []
    this.pageFloats = []
    this.floatKey = null
    return list.length
  }

  // מצב בדיקה: גוף עד החיתוך + ביאורים שעוגנו בו. ok אם הגוף נכנס וכל ביאור חדש התחיל בעמוד (שתי שורות לפחות או כולו)
  test(cut) {
    if (this.metrics) this.metrics.cuts++
    const { g, notes, colTop } = this
    const ps = this.renderBody(cut)
    if (this.hasFloats) this.renderFloats() // לפני המדידה: תמונה בראש העמוד דוחפת את הגוף למטה
    let bodyBottom = !ps.length
      ? colTop
      : this.cols > 1 || this.mixed
        ? this.body.getBoundingClientRect().bottom
        : ps.at(-1).el.getBoundingClientRect().bottom
    if (this.hasFloats) {
      for (const b of [this.ftop, this.fbot])
        if (b.children.length) bodyBottom = Math.max(bodyBottom, b.getBoundingClientRect().bottom)
    }
    if (bodyBottom - colTop > g.ch + 0.5) return { ok: false }
    const endOff = this.endOffset(cut)
    const S = {},
      need = {}
    for (const lane of this.noteLanes) {
      S[lane] = this.lanes[lane].fork()
      need[lane] = this.stopFor(lane, cut.bi, endOff)
      S[lane].stop = need[lane]
    }
    notes.replaceChildren()
    notes.style.marginTop = px(ps.length ? this.notesGap : 0)
    const led = []
    if (this.noteLanes.some(x => S[x].pending)) {
      const limit = colTop + g.ch - notes.getBoundingClientRect().top
      if (limit < 12) return { ok: false }
      this.placeNotes(notes, S, limit, led)
    }
    if (!this.lanesOk(S, need, notes)) return { ok: false }
    return { ok: true, S, led }
  }

  // עימוד חוזר: בזמן הכתיבה העמודים שלפני השינוי לא מעומדים שוב.
  // snapshot – המצב בתחילת עמוד; depGi – הקבוצה המאוחרת ביותר שהעמוד תלוי בה (מה שצויר בו, והבלוקים שאחריו שנבדקו)
  snapshot() {
    return {
      cur: { ...this.cur },
      lanes: Object.fromEntries(this.allLanes.map(x => [x, [this.lanes[x].i, this.lanes[x].k]])),
      carry: [...this.carry],
      ledger: this.flow.ledger.length,
      issues: this.issues.length
    }
  }
  depGi(from) {
    if (!this.giKey) {
      this.giKey = new Map()
      for (const it of this.items) if (it.rec) this.giKey.set(it.rec.key, it.gi)
      for (const l of this.allLanes) for (const r of this.laneRecs[l]) this.giKey.set(r.key, r.gi)
    }
    let dep = -1
    for (const [key] of this.flow.ledger.slice(from)) {
      const gi = this.giKey.get(key)
      if (gi != null && gi > dep) dep = gi
    }
    for (let j = this.cur.bi; j <= this.cur.bi + 2 && j < this.items.length; j++)
      if (this.items[j].gi != null && this.items[j].gi > dep) dep = this.items[j].gi
    if (this.cur.bi + 2 >= this.items.length) dep = Infinity
    return dep
  }
  restore({ snap, pages, ledger, issues, log }) {
    const flow = this.flow
    // העמודים מהעימוד הקודם – מחוץ לשטח המדידה עד סוף העימוד (pageflow.js)
    for (const p of pages) flow.pages.push(p)
    flow.col = flow.stage
    flow.ledger.push(...ledger)
    this.issues.push(...issues)
    this.pageLog = log
    this.cur = { ...snap.cur }
    this.carry = [...snap.carry]
    for (const x of this.allLanes) {
      this.lanes[x].i = snap.lanes[x][0]
      this.lanes[x].k = snap.lanes[x][1]
    }
  }

  // המקום שנשאר ריק בעמוד אחרי הגוף והביאורים (בזמן בדיקה, כשהביאורים צמודים לגוף)
  freeSpace() {
    const notesEl = this.notes,
      lastPiece = this.pieces.at(-1)?.el
    // בטורים / בריצות של מקטע רציף הקטע האחרון אינו בהכרח הנמוך ביותר – מודדים את הגוף (כמו ב־test)
    let bottom = notesEl.children.length
      ? notesEl.getBoundingClientRect().bottom
      : lastPiece
        ? this.lastBottom()
        : this.colTop
    if (this.hasFloats && this.fbot.children.length) bottom = Math.max(bottom, this.fbot.getBoundingClientRect().bottom)
    return this.colTop + this.g.ch - bottom
  }
  lastBottom() {
    return this.cols > 1 || this.mixed
      ? this.body.getBoundingClientRect().bottom
      : this.pieces.at(-1).el.getBoundingClientRect().bottom
  }
  lineH() {
    const firstLine = this.pieces[0]?.el.firstElementChild
    return firstLine ? parseFloat(getComputedStyle(firstLine).lineHeight) || 24 : 24
  }
  atEnd(best) {
    return (
      (best.bi >= this.items.length - 1 && best.e >= this.lastEnd(Math.min(best.bi, this.items.length - 1))) ||
      (this.isBreak(best.bi + 1) && best.e >= this.lastEnd(best.bi))
    )
  }

  commitBody() {
    for (const p of this.pieces) this.flow.ledger.push([p.it.rec.key, p.it.rec.ends[p.from], p.it.rec.ends[p.to]])
  }

  // עמוד חדש (העמוד הראשון הריק משמש כמו שהוא) עם תיבת גוף ותיבת ביאורים
  startPage() {
    const flow = this.flow
    // העמוד הראשון כבר נפתח (adaptive.js) ועוד ריק. בעימוד חוזר אין עמוד פתוח (g) – תמיד עמוד חדש
    if (!(flow.pages.length === 1 && flow.g && !flow.col.children.length)) flow.newPage()
    Object.assign(flow.col.style, { display: 'flex', flexDirection: 'column' })
    this.body = elem('div', 'flow-bodybox')
    this.notes = elem('div', 'flow-notesbox')
    if (this.hasFloats) {
      this.ftop = elem('div', 'flow-floats top')
      this.fbot = elem('div', 'flow-floats bottom')
      flow.col.append(this.ftop, this.body, this.fbot, this.notes)
      this.floatKey = null
    } else flow.col.append(this.body, this.notes)
    // עימוד רגיל ב־2–3 טורים: הגוף בטורים מאוזנים, הביאורים ברוחב מלא בתחתית
    if (this.cols > 1 && !this.mixed) {
      this.body.classList.add('flow-cols')
      Object.assign(this.body.style, this.colCss(this.cols))
    }
    this.pieces = []
    this.colTop = flow.col.getBoundingClientRect().top
  }

  // החיתוך הרחוק ביותר שנכנס: בלוקים שלמים, ואז חיפוש בינארי בתוך הבלוק הראשון שאינו נכנס
  findCut() {
    let best = null,
      stopAtBreak = false
    for (let b = this.cur.bi; b < this.items.length; b++) {
      if (this.items[b].break) {
        stopAtBreak = true
        break
      }
      const last = this.lastEnd(b)
      if (this.items[b].float) {
        // תמונה בראש העמוד או בתחתיתו: נכנסת – בעמוד הזה; לא נכנסת – לעמוד הבא, והטקסט ממשיך כאן
        this.pageFloats.push(b)
        if (this.test({ bi: b, e: last }).ok || (!best && !this.carry.length && !this.pageFloats.slice(0, -1).length)) {
          best = { bi: b, e: last }
          continue
        }
        this.pageFloats.pop()
        this.deferred.push(b)
        best = { bi: b, e: last }
        continue
      }
      if (this.test({ bi: b, e: last }).ok) {
        best = { bi: b, e: last }
        continue
      }
      // פסקה שלא מתפצלת (ליטוש עמוד): עוברת כולה לעמוד הבא, אלא אם היא בראש העמוד
      if (this.items[b].keep && b > this.cur.bi) break
      let lo = (b === this.cur.bi ? this.cur.k : 0) + 1,
        hi = last - 1,
        found = null
      while (lo <= hi) {
        const mid = (lo + hi) >> 1
        if (this.test({ bi: b, e: mid }).ok) {
          found = mid
          lo = mid + 1
        } else hi = mid - 1
      }
      if (found != null) best = { bi: b, e: found }
      break
    }
    return { best, stopAtBreak }
  }

  // שורות יתומות ואלמנות, וכותרת שלא תישאר לבד בתחתית
  adjustCut(best) {
    const { items, cur } = this
    const it = items[best.bi]
    // לפסקה – בלי (1) או לפחות 2 שורות; אחרת לפי החיבור
    const one = it.widow === false || (this.loose && it.widow !== true),
      widows = one ? 1 : it.widow === true ? Math.max(2, this.widows) : this.widows,
      orphans = one ? 1 : it.widow === true ? Math.max(2, this.orphans) : this.orphans
    const last = it.rec.ends.length - 1,
      start = best.bi === cur.bi ? cur.k : 0
    if (best.e < last && best.e > start) {
      const probe = elem('div', 'flow-probe')
      this.body.append(probe)
      {
        const cols = this.colsAt(best.bi)
        if (cols > 1) probe.style.width = this.colWidth(cols)
      }
      const lines = (a, z) => {
        const frag = it.rec.render(it.rec.ends[a], it.rec.ends[z])
        probe.replaceChildren(frag)
        typeset(frag)
        return countLines(frag)
      }
      // הקטע האחרון שמספר השורות שלו עד אליו לכל היותר target
      const lastWithin = (target, hi) => {
        let lo = start + 1,
          ok = null
        while (lo <= hi) {
          const mid = (lo + hi) >> 1
          if (lines(start, mid) <= target) {
            ok = mid
            lo = mid + 1
          } else hi = mid - 1
        }
        return ok
      }
      let cutEnd = best.e
      // חיתוך באמצע שורה (בגלל עוגן של ביאור): חוזרים לסוף השורה השלמה הקודמת
      const here = lines(start, cutEnd)
      const midLine = lines(start, cutEnd + 1) === here
      if (midLine) lines(start, cutEnd)
      // נשאר רווח גדול, והציון שאין לו מקום עומד סמוך לסוף השורה: השורה נגמרת לפניו
      const nearEnd =
        midLine && this.loose && lastLinePart(probe.querySelector('.flow-piece')?.firstElementChild) >= FULL_LINE
      if (midLine && !nearEnd) cutEnd = (here > 1 ? lastWithin(here - 1, cutEnd - 1) : null) ?? start
      const rest = cutEnd > start ? lines(cutEnd, last) : widows
      if (rest < widows) {
        // מעבירים שורות שלמות לעמוד הבא, כדי שלא תישאר שורה בודדת בראש העמוד
        const target = lines(start, cutEnd) - (widows - rest)
        cutEnd = (target > 0 ? lastWithin(target, cutEnd - 1) : null) ?? start
      }
      if (cutEnd > start && start === 0 && lines(0, cutEnd) < orphans) cutEnd = 0
      probe.remove()
      if (cutEnd <= start) {
        if (best.bi > cur.bi) best = { bi: best.bi - 1, e: this.lastEnd(best.bi - 1) }
      } else best = { bi: best.bi, e: cutEnd }
    }
    if (best && items[best.bi].nudge > 0) best = this.nudgeCut(best)
    if (best && best.bi > cur.bi) {
      let headBlock = best.bi
      if ((items[headBlock].heading || items[headBlock].keepNext) && best.e === this.lastEnd(headBlock)) {
        const nxt = headBlock + 1
        if (nxt < items.length && !items[nxt].break) {
          // שרשרת – "פרק ג" ומיד "סימן א" – חוזרים אחורה כל עוד גם הבלוק הקודם כותרת או "שמור עם הבאה",
          // כדי שאף אחד מהם לא יישאר לבד בתחתית; לא מרוקנים את העמוד (עוצרים בבלוק הראשון שלו)
          while (headBlock - 1 > cur.bi && (items[headBlock - 1].heading || items[headBlock - 1].keepNext)) headBlock--
          // שרשרת שממלאת את כל העמוד (גם הבלוק הראשון בו שייך אליה) לא נכנסת לשום עמוד – כמו ב־Word, מתעלמים ממנה
          const whole =
            FootLayout.longChains && headBlock - 1 === cur.bi && (items[cur.bi].heading || items[cur.bi].keepNext)
          if (!whole) best = { bi: headBlock - 1, e: this.lastEnd(headBlock - 1) }
        }
      }
    }
    return best
  }

  // ליטוש עמוד: הפסקה האחרונה בעמוד מעבירה לעמוד הבא את מספר השורות שנבחר
  nudgeCut(best) {
    const { items, cur } = this,
      it = items[best.bi],
      start = best.bi === cur.bi ? cur.k : 0
    if (best.e <= start) return best
    const probe = elem('div', 'flow-probe')
    this.body.append(probe)
    {
      const cols = this.colsAt(best.bi)
      if (cols > 1) probe.style.width = this.colWidth(cols)
    }
    const lines = (a, z) => {
      const frag = it.rec.render(it.rec.ends[a], it.rec.ends[z])
      probe.replaceChildren(frag)
      typeset(frag)
      return countLines(frag)
    }
    const target = lines(start, best.e) - it.nudge
    let cutEnd = start
    if (target > 0) {
      let lo = start + 1,
        hi = best.e - 1
      while (lo <= hi) {
        const mid = (lo + hi) >> 1
        if (lines(start, mid) <= target) {
          cutEnd = mid
          lo = mid + 1
        } else hi = mid - 1
      }
    }
    probe.remove()
    if (cutEnd > start) return { bi: best.bi, e: cutEnd }
    return best.bi > cur.bi ? { bi: best.bi - 1, e: this.lastEnd(best.bi - 1) } : best
  }

  // אין חיתוך תקין בעמוד: המשך ביאורים בלבד, או כפייה של קטע אחד עם דיווח
  fallback(best) {
    const { items, cur, g, notes, flow } = this
    let led
    const carried = this.noteLanes.some(x => this.lanes[x].pending)
    // עמוד שיש בו רק תמונות שנדחו
    if (!best && cur.bi >= items.length && !carried && !this.lanes.margin.pending && this.carry.length) {
      this.renderBody({ bi: cur.bi, e: 0 })
      return { best: { bi: cur.bi, e: 0 }, led: [] }
    }
    if (carried && cur.bi < items.length && !best) {
      // עמוד שכולו המשך ביאורים: אין מקום לשורת גוף עם תחילת הביאורים שלה
      this.renderBody({ bi: cur.bi, e: cur.k })
      notes.style.marginTop = '0'
      const S = this.forkLanes()
      for (const lane in S) S[lane].stop = this.lanes[lane].i + (this.lanes[lane].k > 0 ? 1 : 0)
      led = []
      notes.replaceChildren()
      this.placeNotes(notes, S, g.ch, led)
      if (!led.length) throw Error('ביאור אינו נכנס לעמוד במידות שנבחרו')
      this.commitLanes(S)
      best = { bi: cur.bi, e: cur.k }
    } else if (cur.bi < items.length) {
      // אין התאמה: מכניסים לפחות קטע אחד ומדווחים
      const it = items[cur.bi],
        last = it.rec.ends.length - 1
      let e = cur.k + 1
      while (e < last) {
        this.renderBody({ bi: cur.bi, e: e + 1 })
        if (this.lastBottom() - this.colTop > g.ch) break
        e++
      }
      best = { bi: cur.bi, e }
      this.renderBody(best)
      const endOff = it.rec.ends[e],
        S = {}
      for (const lane of this.noteLanes) {
        S[lane] = this.lanes[lane].fork()
        S[lane].stop = this.stopFor(lane, cur.bi, endOff)
      }
      notes.replaceChildren()
      notes.style.marginTop = px(this.notesGap)
      led = []
      const limit = this.colTop + g.ch - notes.getBoundingClientRect().top
      if (limit > 12) this.placeNotes(notes, S, limit, led)
      this.commitLanes(S)
      this.issues.push({ kind: 'clip', page: flow.pageIndex - 1, msg: 'קטע או ביאור גדולים מדי לעמוד' })
    } else {
      const S = this.forkLanes()
      this.renderBody({ bi: cur.bi, e: 0 })
      led = []
      notes.style.marginTop = '0'
      this.placeNotes(notes, S, g.ch, led)
      if (!led.length && !this.lanes.margin.pending) throw Error('ביאור אינו נכנס לעמוד במידות שנבחרו')
      this.commitLanes(S)
      best = { bi: cur.bi, e: 0 }
    }
    return { best, led }
  }

  // ביאורי שוליים ליד העוגן: בגובה השורה של הציון, או בראש הפסקה (settings.sideHead.at === 'top').
  // בפסקה ארוכה (סעיף שלם במשנה ברורה) ההבדל גדול – בראש הפסקה הכותרת יכולה להיות רחוקה מהשורה שלה
  placeMargin(best) {
    if (!this.laneRecs.margin.length) return
    const { flow, g, colTop } = this
    const atLine = sideConf(flow.meta).at !== 'top'
    const ms = this.lanes.margin
    ms.stop = this.stopFor('margin', best.bi, this.endOffset(best))
    while (ms.pending) {
      const rec = ms.records[ms.i],
        margin = flow.marginOf(noteSystem(flow.meta, rec.attrs.sys)),
        pc = this.pieces.find(p => p.it.gi === rec.gi)
      let anchorY = pc ? pc.el.getBoundingClientRect().top - colTop : 0
      const mark = atLine ? pc?.el.querySelector(`[data-nid="${CSS.escape(rec.attrs.id)}"]`) : null
      const line = mark?.getClientRects()[0]
      if (line) anchorY = Math.max(anchorY, line.top - colTop)
      const mtop = Math.max(anchorY, margin.getBoundingClientRect().height)
      const group = elem('div', 'margin-group')
      group.style.paddingTop = px(Math.max(0, mtop - margin.getBoundingClientRect().height))
      margin.append(group)
      const host = elem('div', '')
      group.append(host)
      const one = ms.fork()
      one.stop = ms.i + 1
      if (!one.consume(host, g.ch - mtop - 1, flow.ledger)) {
        group.remove()
        break
      }
      ms.i = one.i
      ms.k = one.k
    }
    ms.stop = ms.records.length
  }

  advance(best, stopAtBreak, led, placed = 0) {
    const before = this.cur,
      items = this.items
    if (best.bi < items.length) {
      const last = this.lastEnd(best.bi)
      this.cur = best.e >= last ? { bi: best.bi + 1, k: 0 } : { bi: best.bi, k: best.e }
    }
    if (stopAtBreak && this.cur.bi < items.length && this.isBreak(this.cur.bi)) {
      if (items[this.cur.bi].parity) this.needParity = items[this.cur.bi].parity
      this.cur = { bi: this.cur.bi + 1, k: 0 }
    }
    if (before.bi === this.cur.bi && before.k === this.cur.k && !led.length && !this.pieces.length && !placed)
      throw Error('העימוד נתקע: קטע אינו נכנס לעמוד')
  }
}
