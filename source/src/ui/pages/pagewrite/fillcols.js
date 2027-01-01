// שיטות של PageWrite (דפי הכתיבה), לפי נושא. המחלקה עצמה ב־pagewrite.js מצרפת את כל החלקים (composeParts).
// עמוד של מסמך Word בטורים: כל טור מתמלא עד סוף העמוד ורק אז הטקסט ממשיך בטור הבא, והערות השוליים בתחתית הטור של הציון.
// לפני מעבר מקטע רציף Word מאזן את הטורים, וגם כאן. כל טור מחושב כמו עמוד (measure.js onePage), והמעברים ביניהם נכפים
// בציור – אחרת הדפדפן היה מאזן.
import { NotesAcc } from './notesacc.js'
import { noteColumns } from './wordcols.js'

const TRIES = 14 // חיפוש גובה הטורים המאוזנים, עד לשבר של פיקסל

const heightOf = p => Math.max(0, p.endY - p.y0)
const bodyOf = part => Math.max(0, ...part.cols.map(heightOf))

export class PWFill {
  /** המקטעים עם היחידות שלהם: end – היחידה הראשונה שאחרי המקטע @param {any} ctx */
  fillRuns(ctx) {
    const { leaves, colInfo } = ctx
    let i = 0
    return colInfo.runs.map(r => {
      while (i < leaves.length && leaves[i].blockPos < r.to) i++
      return { ...r, c: r.sect.n === colInfo.n ? r.sect.n : 1, end: i }
    })
  }

  /** עמוד אחד @param {any} ctx @param {any} state */
  fillPage(ctx, state) {
    const { leaves, g } = ctx
    ctx.fillRuns ||= this.fillRuns(ctx)
    const blank = this.blankBefore(ctx, state)
    if (blank) return blank
    const cap = g.contentH - (ctx.cap || 0)
    const page = {
      uid: ++this.uidSeq,
      y0: state.y0,
      endY: state.y0,
      bodyH: 0,
      notes: [],
      est: 0,
      slack: 0, // כמה הערות של טור אחד יכולות לעלות לצד הטקסט של טור אחר
      bands: [],
      colBreaks: [],
      spans: [],
      brk: null,
      carryIn: state.carry || null,
      carryOut: null,
      endList: [],
      endH: 0,
      headH: 0
    }
    let st = state,
      seq = 0 // סדר המעברים: סוף מקטע ותחילת הבא הם באותו מקום בחיבור
    for (;;) {
      let at = ctx.fillRuns.findIndex(r => st.i < r.end)
      // הטקסט נגמר והערה ארוכה עוד לא
      if (at < 0 && st.carry) at = ctx.fillRuns.length - 1
      const run = ctx.fillRuns[at]
      if (!run) return { page, next: null }
      const part = this.fillBand(ctx, st, run, page, cap)
      const { cols, brk, next } = part
      // מקטע שלא נכנסה ממנו אף שורה: העמוד נגמר לפניו
      const empty = page.bodyH > 0 && brk && brk.pos <= (leaves[st.i]?.blockPos ?? 0) && !cols.some(p => p.notes.length)
      if (!empty) {
        this.addBand(page, run, part, g.contentH)
        page.endY = cols.at(-1).endY
        if (run.c > 1) {
          // תמיד n-1 מעברים, גם כשהטקסט נגמר באמצע: בלי מעבר הדפדפן מחלק את מה שיש בין הטורים
          const end = brk ? brk.pos : run.to
          for (let k = 0; k < run.c - 1; k++) {
            const b = k < cols.length - 1 ? cols[k].brk : null
            page.colBreaks.push({
              id: this.uidSeq + '.' + at + '.' + k,
              seq: seq++,
              pos: b ? b.pos : end,
              inline: b ? b.kind === 'inline' : brk?.kind === 'inline',
              line: b?.line,
              lead: !k && !heightOf(cols[0])
            })
          }
        }
      }
      if (brk) {
        page.brk = brk
        page.carryOut = cols.at(-1).carryOut
        return { page, next }
      }
      const after = ctx.fillRuns[at + 1]
      if (!after || run.end >= leaves.length) return { page, next: null }
      const L = leaves[run.end]
      st = { i: run.end, li: 0, y0: this.blockTop(ctx, L, page.endY) }
      if (run.next !== 'continuous') {
        page.brk = { kind: 'block', pos: L.blockPos, forced: true }
        return { page, next: st }
      }
      // ההערות כבר עומדות לצד הטקסט: המקטע הבא, שמתחיל מתחת לכל הטורים, היה עולה עליהן
      if (page.bodyH + page.est > cap + 0.5) {
        page.brk = { kind: 'block', pos: L.blockPos }
        return { page, next: st }
      }
      // שני מקטעים רצופים באותו מספר טורים: רצועה ברוחב מלא מפרידה ביניהם
      if (run.c > 1 && after.c > 1) page.spans.push({ id: this.uidSeq + '.' + at, seq: seq++, pos: L.blockPos })
    }
  }

  /** החלק של מקטע שנכנס במה שנשאר מהעמוד @returns {{ cols: any[], brk: any, next: any, est?: number }} */
  fillBand(ctx, st, run, page, cap) {
    const wide = run.c > 1 && noteColumns(ctx.colInfo, run.from) < 2,
      group = page.bands.at(-1),
      same = group?.c === (wide ? 1 : run.c),
      placed = page.bodyH > 0
    // הערות של אותו מספר טורים מצטרפות לטורים שכבר בתחתית העמוד (used); של מספר אחר – עומדות מתחתיהן
    const used = same ? group.h : null,
      left = cap - page.bodyH - page.est + (used ? Math.max(...used) : 0)
    if (wide) return this.fillWide(ctx, st, run, left - (used ? used[0] : 0), placed)
    let room = left
    for (let t = 0; ; t++) {
      const slot = { room, placed, used },
        part = this.fillBalance(ctx, st, run, this.fillCols(ctx, st, run, slot), slot)
      if (page.bands.length < (used ? 2 : 1) || t > 5) return part
      // מעל להערות עומדות הערות של מקטע קודם, ולכן הן לא יכולות לעלות לצד הטקסט של טור אחר
      const over = bodyOf(part) + Math.max(...part.cols.map((p, k) => p.est + (used?.[k] || 0))) - left
      if (over <= 0.5) return part
      room -= over
    }
  }
  /** החלק שנכנס: הגובה של הטקסט ושל ההערות @param {any} page */
  addBand(page, run, part, full) {
    const { cols } = part,
      body = bodyOf(part),
      wide = part.est != null,
      count = wide ? 1 : run.c
    if (cols.some(p => p.notes.length)) {
      if (page.bands.at(-1)?.c !== count) page.bands.push({ c: count, h: Array(count).fill(0) })
      const band = page.bands.length - 1,
        { h } = page.bands[band]
      if (wide) h[0] += part.est
      else cols.forEach((p, k) => (h[k] += p.est))
      cols.forEach((p, k) => page.notes.push(...p.notes.map(n => ({ ...n, band, col: wide ? 0 : k }))))
    }
    const own = page.bands.length === 1 && page.bands[0].c === run.c ? page.bands[0].h : null
    page.est = page.bands.reduce((sum, { h }) => sum + Math.max(...h), 0)
    page.slack = own ? body + page.est - Math.max(...own.map((h, k) => h + (cols[k] ? heightOf(cols[k]) : 0))) : 0
    page.bodyH += body
    page.over = Math.max(0, page.bodyH + page.est - page.slack - full)
  }
  /** לפני מעבר מקטע רציף: הגובה הקטן ביותר שבו כל המקטע נכנס לטורים */
  fillBalance(ctx, st, run, full, slot) {
    if (run.c < 2 || run.next !== 'continuous' || full.brk || full.cols.some(p => p.brk?.col)) return full
    let best = full,
      hi = Math.max(...full.cols.map(p => p.endY - p.y0)),
      lo = full.cols.reduce((a, p) => a + p.endY - p.y0, 0) / run.c - 1
    for (let t = 0; t < TRIES && hi - lo > 0.5; t++) {
      const body = (lo + hi) / 2,
        made = this.fillCols(ctx, st, run, { ...slot, body })
      if (made.brk || made.cols.some(p => p.endY - p.y0 > body + 0.5)) lo = body
      else {
        best = made
        hi = Math.max(...made.cols.map(p => p.endY - p.y0))
      }
    }
    return best
  }
  fillCols(ctx, st, run, slot) {
    const cols = []
    let next = st
    for (let k = 0; k < run.c; k++) {
      ctx.slot = { ...slot, room: slot.room - (slot.used?.[k] || 0), end: run.end }
      const made = this.onePage(ctx, next)
      ctx.slot = null
      cols.push(made.page)
      const { brk, carryOut } = made.page,
        last = k === run.c - 1
      if (!brk) {
        if (!carryOut) return { cols, brk: null, next: null }
        // הטקסט של המקטע נגמר, וההערה ממשיכה בטור הבא או בעמוד הבא
        next = { i: run.end, li: 0, y0: made.page.endY, carry: carryOut }
        if (!last) continue
        return { cols, ...this.afterRun(ctx, run, made.page.endY, carryOut) }
      }
      next = made.next
      if (brk.forced || last) return { cols, brk, next }
    }
  }
  /**
   * בקובץ נקבע שההערות לרוחב העמוד: הן משותפות לכל הטורים, והמקום שלהן ידוע רק אחרי שיודעים אילו ציונים בעמוד.
   * מחפשים את המקום הקטן ביותר שמספיק להן; אם אין כזה בלי להשאיר רווח – ההערה האחרונה ממשיכה בעמוד הבא
   */
  fillWide(ctx, st, run, room, placed) {
    const { notes, heights, leaves } = ctx,
      { carry, ...bare } = st,
      from = st.li ? (leaves[st.i].lineStarts?.[st.li] ?? 0) : (leaves[st.i]?.pos ?? Infinity)
    const at = est => {
      const slot = { room: room - est, placed }
      ctx.notes = []
      const made = this.fillBalance(ctx, bare, run, this.fillCols(ctx, bare, run, slot), slot)
      ctx.notes = notes
      const to = made.brk ? made.brk.pos : run.to,
        here = notes.filter(n => n.pos >= from && n.pos < to),
        acc = new NotesAcc(heights)
      if (carry) {
        const max = Math.floor((room * 0.6 - heights.pad - heights.rowPad) / (heights.lh || 1))
        acc.resume(carry, Math.max(2, max), room * 0.6)
      }
      const res = acc.fit(here, est + 0.5)
      acc.add(here, res || acc.defer(here, est + 0.5))
      // יחידה שלא נכנסת גם בעמוד ריק נלקחת כולה, ואז הטקסט גבוה ממה שנשאר לו
      const fits = bodyOf(made) <= room - est + 0.5,
        whole = fits && !!res && !res.split
      return { ...made, acc, est: acc.h, whole, ok: fits && !!res, held: fits && here.length > 0, gap: est - acc.h }
    }
    const least = good => {
      let lo = 0,
        hi = room,
        best = null
      for (let t = 0; t < TRIES && hi - lo > 1; t++) {
        const est = t ? (lo + hi) / 2 : 0,
          made = at(est)
        if (made[good]) {
          best = made
          hi = est
        } else lo = est
        if (!t && best) break
      }
      return best
    }
    let made = least('whole')
    if (!made || made.gap > 3 * heights.lh) made = least('ok') || made
    // כמה הערות ארוכות באותה שורה: בלי לדחות חלק מהן השורה הייתה עוברת לעמוד הבא
    if (!made || made.gap > 3 * heights.lh) made = this.fillHeld(at, room, made)
    const carryOut = made.acc.carryOut()
    made.cols.forEach((p, k) => (p.notes = k ? [] : made.acc.list))
    const last = made.cols.at(-1)
    last.carryOut = carryOut
    if (!carryOut) return made
    if (made.brk) return { ...made, next: { ...made.next, carry: carryOut } }
    return { ...made, ...this.afterRun(ctx, run, last.endY, carryOut) }
  }
  /** המקום הגדול ביותר להערות שעוד משאיר בעמוד שורה עם ציון. מה שלא נכנס מתחיל בעמוד הבא @param {any} made מה שנמצא בלי לדחות */
  fillHeld(at, room, made) {
    let lo = 0,
      hi = room,
      best = null
    for (let t = 0; t < TRIES && hi - lo > 1; t++) {
      const est = (lo + hi) / 2,
        next = at(est)
      if (next.held) {
        best = next
        lo = est
      } else hi = est
    }
    return made && !(best?.gap < made.gap) ? made : best || at(0)
  }
  /** הטקסט של המקטע נגמר וההערה האחרונה שלו ממשיכה בעמוד הבא */
  afterRun(ctx, run, endY, carry) {
    const L = ctx.leaves[run.end]
    return {
      brk: L ? { kind: 'block', pos: L.blockPos } : { kind: 'endpage', pos: ctx.doc.content.size },
      next: { i: run.end, li: 0, y0: L ? this.blockTop(ctx, L, endY) : endY, carry }
    }
  }
}
