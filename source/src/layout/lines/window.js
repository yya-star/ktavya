// כמה עמודים מתוך החיבור, בלי לעמד את כולו (התצוגה המקדימה ביוצר התבניות). המספור, המקטעים והסימן נקבעים לפי החיבור
// השלם, ורק הפסקאות שמ־from ועד to נמדדות.
// start – איפה מתחיל העמוד המבוקש: { top, id, off, skip } – פסקה בחיבור, הקטע שלה, מקום בתוכו, וכמה עמודים אחריו;
// null – מההתחלה. number – המספר של העמוד הזה בחיבור (מ־0, זוגי), ו־count – כמה עמודים מציגים

const piecesOf = data => data.body.flatMap(run => run.pieces || run.columns.flat())
const startOf = p => ({ top: p.block.nth, id: p.block.key, off: p.block.lines[p.from].from })

export class PageWindow {
  /** @param {{ from: number, to: number, start: any, number: number, count: number }} range */
  constructor(range) {
    Object.assign(this, range)
    this.reset()
  }
  reset() {
    this.seen = 0
    this.found = this.start ? null : 0
  }
  holds(data) {
    const { top, id, off } = this.start
    return piecesOf(data).some(({ block, from, to }) => {
      if (block.nth !== top) return block.nth > top
      const first = block.lines[from],
        last = block.lines[to - 1]
      return block.key === id && first.from <= off && (off < last.to || first.from === off)
    })
  }
  /** יש כבר כל מה שמציגים, ועוד עמוד אחד: ממנו יודעים איפה מתחילים הבאים @param {any[]} log */
  full(log) {
    for (; this.found == null && this.seen < log.length; this.seen++)
      if (this.holds(log[this.seen].data)) this.found = this.seen + (this.start.skip || 0)
    return this.found != null && log.length > this.found + this.count
  }
  /** העמוד הראשון שמציגים @param {any[]} log */
  first(log) {
    return Math.max(0, Math.min(this.found ?? log.length - 1, log.length - 1))
  }
}

/** איפה מתחיל עמוד i: הטקסט שפותח אותו, ובעמוד שכולו המשך של ביאורים – העמוד האחרון שלפניו שיש בו טקסט
 * @param {any[]} log @param {number} i */
export function startAt(log, i) {
  for (let k = i; log[i] && k >= 0; k--) {
    const [p] = piecesOf(log[k].data)
    if (p) return { ...startOf(p), skip: i - k }
  }
  return null
}
