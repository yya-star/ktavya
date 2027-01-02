// @ts-check
// דפי הכתיבה בפריסת הדפסה: כמה הערות ממשיכות לעמוד הבא, אחת לכל היותר מכל סוג. כל הערה מתחילה בעמוד של הציון שלה, ולכן
// כששורה אחת מביאה כמה הערות ארוכות, בלי זה היא היתה עוברת לעמוד הבא ומשאירה רווח. בשימוש רק בעמוד כזה (fillblank.js),
// ובעמוד שכמה הערות ממשיכות אליו
import { NotesAcc } from './notesacc.js'

const LEAST = 2 // שורות של הערה בכל עמוד, לפחות

/** @typedef {{ n: any, from: number, also?: { n: any, from: number }[] }} Carry */

export class ManyNotes extends NotesAcc {
  /** @param {any} heights @param {boolean} many האם לחתוך כאן יותר מהערה אחת */
  constructor(heights, many) {
    super(heights)
    this.many = many
    /** @type {Map<string, number>} */
    this.cuts = new Map() // סוג הערה ← המקום ברשימה של ההערה שנחתכה
    this.held = new Set() // סוגים שההמשך שלהם ארוך גם מהעמוד הזה
  }
  rest(item) {
    return this.lines(item) - (item.from || 0)
  }
  fullOf(item) {
    return this.partH(item, item.from || 0, null)
  }
  // גובה העמוד כשכל ההערות שלו שלמות, חוץ מהמשך שארוך ממנו
  fullH() {
    let h = this.h
    for (const [sys, idx] of this.cuts)
      if (!this.held.has(sys)) h += this.fullOf(this.list[idx]) - this.itemH(this.list[idx])
    return h
  }
  with(notes) {
    return this.fullH() + this.extra(notes)
  }
  // ההערה האחרונה מכל סוג, מהארוכה לקצרה, וכמה מקום מתפנה כשנשארות ממנה שתי שורות
  ends(notes) {
    const last = new Map()
    for (const item of [...this.list, ...notes]) if (!this.held.has(item.sys)) last.set(item.sys, item)
    return [...last.values()]
      .filter(item => this.rest(item) > LEAST)
      .map(item => ({
        item,
        rest: this.rest(item),
        saves: this.fullOf(item) - this.partH(item, item.from || 0, LEAST)
      }))
      .filter(end => end.saves > 0)
      .sort((a, b) => b.rest - a.rest)
  }
  minH() {
    return this.H.lh ? this.fullH() - this.ends([]).reduce((sum, end) => sum + end.saves, 0) : this.h
  }
  /** @returns {any} */
  fit(notes, room) {
    if (notes.some(n => this.held.has(n.sys))) return null
    const total = this.with(notes)
    if (total <= room) return { split: null, cuts: [] }
    if (!this.H.lh) return null
    const ends = this.ends(notes)
    // כמה שפחות חיתוכים: קודם הערה אחת, הארוכה שמספיקה, ורק אחר כך עוד אחת מסוג אחר
    const one = ends.find(end => total - end.saves <= room),
      cuts = []
    if (!one && !this.many) return null
    let left = total
    for (const end of one ? [one] : ends) {
      left -= end.saves
      cuts.push(end)
      if (left <= room) break
    }
    if (left > room) return null
    // המקום שנשאר הולך להערה הארוכה
    const spare = cuts[0],
      from = spare.item.from || 0,
      k = this.linesIn(spare.item, room - left + this.partH(spare.item, from, LEAST), spare.rest)
    const all = cuts.map((end, q) => ({ id: end.item.id, k: q ? LEAST : Math.max(LEAST, k) }))
    return { split: all[0], cuts: all }
  }
  add(notes, res) {
    for (const [sys, idx] of this.cuts) {
      if (this.held.has(sys)) continue
      this.h += this.fullOf(this.list[idx]) - this.itemH(this.list[idx])
      this.list[idx].count = null
      this.cuts.delete(sys)
    }
    super.add(notes, null)
    for (const { id, k } of res?.cuts || []) {
      const idx = this.list.map(item => item.id).lastIndexOf(id),
        item = this.list[idx]
      this.h -= this.itemH(item)
      item.count = k
      this.h += this.itemH(item)
      this.cuts.set(item.sys, idx)
    }
  }
  /** כל ההמשכים מהעמוד הקודם. כשאין להם מקום יחד, הארוכים ממשיכים גם לעמוד שאחריו @param {any} carry */
  resume(carry, _max, room) {
    const parts = [carry, ...(carry.also || [])]
    for (const { n, from } of parts) this.addPart(n, from, null)
    for (const { item } of this.ends([])) {
      const over = this.h - room
      if (over <= 0) break
      const whole = this.itemH(item),
        k = Math.max(LEAST, this.linesIn(item, whole - over, this.rest(item)))
      item.count = Math.min(k, this.rest(item) - 1)
      this.h += this.itemH(item) - whole
      this.cuts.set(item.sys, this.list.indexOf(item))
      this.held.add(item.sys)
    }
    this.locked = null
  }
  unsplit() {
    this.h = this.fullH()
    for (const [sys, idx] of this.cuts) if (!this.held.has(sys)) this.list[idx].count = null
  }
  /** @returns {any} */
  carryOut() {
    const out = [...this.cuts.values()]
      .sort((a, b) => a - b)
      .map(idx => {
        const { from, count, ...n } = this.list[idx]
        return { n, from: (from || 0) + count }
      })
    return out.length ? { ...out[0], ...(out.length > 1 && { also: out.slice(1) }) } : null
  }
  /** @returns {any} */
  snap() {
    return { ...super.snap(), cuts: new Map(this.cuts) }
  }
  restore(saved) {
    super.restore(saved)
    this.cuts = new Map(saved.cuts)
  }
}
