// עמודים מלאים (הגדרות › למפתחים, bookFill): הרווח שנשאר בין הגוף לביאורים מתחלק לפני הפסקאות ובין השורות של הגוף.
// חשבון בלבד: התוספות נרשמות בקטעים (lead, spread), והציור מוסיף אותן

// כמה מותר לרווח בין השורות לגדול בלי שזה ייראה לעין: חלק מגובה השורה, ולכל היותר בפיקסלים
const LINE_PART = 0.08,
  LINE_MAX = 1.8,
  LEAST = 0.5 // פיקסלים שלא שווה לחלק

const slack = p => Math.min(LINE_MAX, p.block.lines[p.from].h * LINE_PART) - (p.spread || 0)
// כמה רווחים בין שורות אפשר להרחיב בקטע. טבלה, תמונה, אות פותחת וכותרת נשארות כמו שהן
const gapsOf = p => {
  const b = p.block
  return b.solid || b.rows || b.cap || b.fig || b.heading ? 0 : p.to - p.from - 1
}
const sum = (list, f) => list.reduce((a, x) => a + f(x), 0)

/** מחלק עד free פיקסלים ברצפים של הגוף @param {any[]} runs @param {number} free @param {number} line גובה שורה
 * @returns {number} בכמה הגוף גדל */
export function stretchPage(runs, free, line) {
  if (free < LEAST || runs.some(r => r.pieces.some(p => p.block.node?.type.name === 'title_page'))) return 0
  const slots = []
  let first = true
  for (const run of runs) {
    // הטורים גדלים יחד, כדי שיישארו שווים: כמה שיכול הטור שיש בו הכי פחות שורות
    if (run.columns) {
      const cols = run.columns.filter(c => c.length),
        most = Math.min(...cols.map(c => sum(c, p => gapsOf(p) * Math.max(0, slack(p)))))
      slots.push({
        most,
        add(px) {
          run.height += px
          for (const c of cols) {
            const all = sum(c, p => gapsOf(p) * Math.max(0, slack(p)))
            for (const p of c) if (gapsOf(p)) p.spread = (p.spread || 0) + (px * Math.max(0, slack(p))) / all
          }
        }
      })
    } else
      for (const p of run.pieces) {
        if (!first) slots.push({ most: p.block.heading ? line : line / 2, add: px => (p.lead = px) })
        first = false
        const n = gapsOf(p)
        if (n) slots.push({ most: n * slack(p), add: px => (p.spread = px / n) })
      }
    first = false
  }
  const total = sum(slots, s => s.most)
  if (!(total > 0)) return 0
  const part = Math.min(1, free / total)
  for (const s of slots) if (s.most > 0) s.add(s.most * part)
  return total * part
}
