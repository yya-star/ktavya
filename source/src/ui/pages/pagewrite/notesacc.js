// @ts-check
// הועבר כמות שהוא מ־pagewrite.js

// סיכום גובה הביאורים של עמוד: ריפוד, כותרת לכל מערכת שמופיעה, וכל ביאור
export class NotesAcc {
  // הביאור האחרון בעמוד יכול להתחלק (שורות ראשונות כאן, ההמשך בראש בלוק הביאורים של העמוד הבא)
  constructor(heights) {
    this.H = heights
    this.list = []
    this.h = 0
    this.sys = new Map()
    this.split = null
    this.locked = null
    this.more = [] // הערות שהציון שלהן בעמוד והן מתחילות בטור או בעמוד הבא (fillcols.js)
  }
  // מערכת בטורים: בלוק הביאורים שלה מתאזן בין הטורים, ולכן כל שורה תופסת 1/טורים מהגובה
  cols(n) {
    return this.H.cols?.get(n.sys) || 1
  }
  // הרווח בין הטורים שלה, בפיקסלים
  gap(n) {
    return this.H.gaps?.get(n.sys) || 0
  }
  lines(n) {
    const H = this.H
    return H.lh ? Math.max(1, Math.round(((H.row.get(n.id) || 0) - H.rowPad) / H.lh)) : 1
  }
  // גובה חלק: from = השורה הראשונה, count = מספר השורות (null = עד הסוף)
  partH(n, from, count) {
    if (this.cols(n) > 1 && (from || count != null)) return this.colPartH(n, from, count)
    return this.realH(n, from, count) / this.cols(n)
  }
  // חלק של ביאור במערכת בטורים: חלון בטורים משלו (render.js clipEl) – השורות חלקי הטורים, מעוגל למעלה
  colPartH(n, from, count) {
    const H = this.H
    const lines = count ?? Math.max(1, this.lines(n) - from)
    return Math.ceil(lines / this.cols(n)) * H.lh + H.rowPad
  }
  // כמה שורות של הביאור נכנסות בגובה room, מתוך rest. בטורים השורה האחרונה תופסת מקום בכל הטורים, גם כשרק אחד מהם מלא
  linesIn(n, room, rest) {
    const { lh, rowPad } = this.H,
      cols = this.cols(n)
    if (cols < 2) return Math.floor((room - rowPad / 2) / lh)
    return Math.min(rest - 1, Math.floor((room - rowPad) / lh) * cols)
  }
  // הגובה של החלק עצמו (בתוך הטור)
  realH(n, from, count) {
    const H = this.H
    if (!from && count == null) return H.row.get(n.id) || 0
    if (count == null) return (this.lines(n) - from) * H.lh + H.rowPad
    return count * H.lh + H.rowPad / 2
  }
  itemH(it) {
    return this.partH(it, it.from || 0, it.count ?? null)
  }
  headFor(sys, seen) {
    if (this.sys.has(sys) || seen?.has(sys)) return 0
    seen?.add(sys)
    // בטורים – גם עיגול האיזון: הטור הארוך עד שורה אחת יותר מהממוצע
    const c = this.H.cols?.get(sys) || 1
    return (this.H.head.get(sys) || 0) + (c > 1 ? (this.H.lh * (c - 1)) / c : 0)
  }
  extra(ns) {
    if (!ns.length) return 0
    let d = this.list.length ? 0 : this.H.pad
    const seen = new Set()
    for (const n of ns) d += (this.H.row.get(n.id) || 0) / this.cols(n) + this.headFor(n.sys, seen)
    return d
  }
  // הביאור שהתחלק חוזר להיות שלם כשנוסף אחריו ביאור מאותה מערכת
  joins(ns) {
    return !!this.split && ns.some(n => n.sys === this.split.n.sys)
  }
  fullH() {
    if (!this.split) return this.h
    const it = this.list[this.split.idx]
    return this.h - this.itemH(it) + this.partH(it, it.from || 0, null)
  }
  with(ns) {
    return (this.joins(ns) ? this.fullH() : this.h) + this.extra(ns)
  }
  // מועמדים לחלוקה: הביאור האחרון של כל מערכת (רק חלוקה אחת בעמוד)
  candidates(ns) {
    const last = new Map()
    this.list.forEach((it, idx) => last.set(it.sys, { it, idx, inNs: false }))
    for (const n of ns) last.set(n.sys, { it: n, inNs: true })
    return [...last.values()]
  }
  minH() {
    const H = this.H
    if (!this.list.length || this.locked || !H.lh) return this.h
    let best = 0
    for (const c of this.candidates([])) {
      const it = c.it,
        cur = this.itemH(it),
        full = this.partH(it, it.from || 0, null)
      if (this.split && this.split.idx !== c.idx) continue
      best = Math.max(best, cur - Math.min(full, (2 * H.lh + H.rowPad / 2) / this.cols(it)))
    }
    return this.h - Math.max(0, best)
  }
  // האם ns נכנס במקום room; אם רק בחלוקת ביאור – מחזיר את החלוקה (הביאור הארוך ביותר שאפשר)
  fit(notes, room) {
    if (this.more.length && notes.length) return null
    const total = this.with(notes)
    if (total <= room) return { split: null }
    const H = this.H
    if (!H.lh || this.locked) return null
    let best = null
    for (const c of this.candidates(notes)) {
      const item = c.it
      if (this.split && !this.joins(notes) && (c.inNs || c.idx !== this.split.idx)) continue
      const from = c.inNs ? 0 : item.from || 0
      const cur = c.inNs
        ? (H.row.get(item.id) || 0) / this.cols(item)
        : this.split && c.idx === this.split.idx && this.joins(notes)
          ? this.partH(item, from, null)
          : this.itemH(item)
      const base = total - cur
      const rest = this.lines(item) - from
      const k = this.linesIn(item, room - base, rest)
      if (k >= 2 && rest - k >= 1 && (!best || rest > best.rest)) best = { id: item.id, k, rest }
    }
    return best ? { split: { id: best.id, k: best.k } } : null
  }
  /** כמה הערות באותה שורה, שגם בחלוקה אין להן מקום: כמה מהן נכנסות (keep). השאר מתחילות בטור או בעמוד הבא, לפי הסדר */
  defer(notes, room) {
    for (let keep = notes.length - 1; keep > 0; keep--) {
      const res = this.fit(notes.slice(0, keep), room)
      if (res) return { ...res, keep }
    }
    return { split: null, keep: 0 }
  }
  add(notes, res) {
    if (res?.keep != null) {
      this.more.push(...notes.slice(res.keep))
      notes = notes.slice(0, res.keep)
    }
    if (this.joins(notes)) {
      const item = this.list[this.split.idx]
      this.h += this.partH(item, item.from || 0, null) - this.itemH(item)
      item.count = null
      this.split = null
    }
    if (notes.length) {
      this.h += this.extra(notes)
      for (const n of notes) {
        this.list.push({ ...n })
        this.sys.set(n.sys, (this.sys.get(n.sys) || 0) + 1)
      }
    }
    const sp = res?.split
    if (sp) {
      let idx = -1
      for (let q = this.list.length - 1; q >= 0; q--)
        if (this.list[q].id === sp.id) {
          idx = q
          break
        }
      const item = this.list[idx]
      if (item) {
        if (this.split && this.split.idx !== idx) {
          const o = this.list[this.split.idx]
          this.h += this.partH(o, o.from || 0, null) - this.itemH(o)
          o.count = null
        }
        const before = this.itemH(item)
        item.count = sp.k
        this.h += this.itemH(item) - before
        this.split = { idx, n: item, from: (item.from || 0) + sp.k }
      }
    }
  }
  // חלק שממשיך מהעמוד הקודם, בראש העמוד
  addPart(n, from, count) {
    const it = { ...n, from, count }
    this.h += (this.list.length ? 0 : this.H.pad) + this.headFor(n.sys) + this.itemH(it)
    this.list.push(it)
    this.sys.set(n.sys, (this.sys.get(n.sys) || 0) + 1)
    if (count != null) this.locked = { n, from: from + count }
  }
  /** מה שממשיך מהעמוד הקודם, עד max שורות מההערה הראשונה, וההערות שעוד לא התחילו, עד הגובה room
   * @param {{ n: any, from: number, more?: any[] }} carry @param {number} max @param {number} room */
  resume(carry, max, room) {
    const { n, from, more = [] } = carry
    this.addPart(n, from, this.lines(n) - from > max ? max : null)
    for (let q = 0; q < more.length; q++) {
      const next = more[q]
      if (!this.locked && this.with([next]) <= room) {
        this.add([next])
        continue
      }
      const k = this.linesIn(next, room - this.h - this.headFor(next.sys), this.lines(next)),
        part = !this.locked && k >= 2 && k < this.lines(next)
      if (part) this.addPart(next, 0, k)
      this.more = more.slice(part ? q + 1 : q)
      return
    }
  }
  // סוף המסמך: אין עמוד הבא, הביאור נשאר שלם
  unsplit() {
    if (!this.split) return
    const item = this.list[this.split.idx]
    this.h += this.partH(item, item.from || 0, null) - this.itemH(item)
    item.count = null
    this.split = null
  }
  carryOut() {
    const c = this.split || this.locked
    if (!c) return this.more.length ? { n: this.more[0], from: 0, more: this.more.slice(1) } : null
    const { from, count, ...n } = c.n
    return { n, from: c.from, ...(this.more.length && { more: this.more }) }
  }
  addItems(items) {
    for (const item of items) {
      if (!item.from && item.count == null) this.add([item])
      else this.addPart(item, item.from || 0, item.count ?? null)
    }
  }
  snap() {
    return {
      list: this.list.map(x => ({ ...x })),
      h: this.h,
      sys: new Map(this.sys),
      split: this.split && { ...this.split },
      locked: this.locked,
      more: [...this.more]
    }
  }
  restore(s) {
    this.list = s.list
    this.h = s.h
    this.sys = s.sys
    this.split = s.split ? { ...s.split, n: s.list[s.split.idx] } : null
    this.locked = s.locked
    this.more = s.more
  }
}
