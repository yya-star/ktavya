// עמודים מלאים (הגדרות › למפתחים, bookFill): הרווח שנשאר בין הגוף לביאורים מתחלק לפני הפסקאות ובין השורות של הגוף.
// חשבון בלבד: התוספות נרשמות בקטעים (lead, spread), והציור מוסיף אותן

import { rowsOf, spreadRows } from './grid.js'

// כמה מותר לרווח בין השורות לגדול בלי שזה ייראה לעין: חלק מגובה השורה, ולכל היותר בפיקסלים
const LINE_PART = 0.08,
  LINE_MAX = 1.8,
  LEAST = 0.5 // פיקסלים שלא שווה לחלק

/** בכמה פיקסלים רצף ברשת יכול לגדול @param {{ height: number, pitch: number }} run */
export const rowRoom = run => Math.max(0, rowsOf(run) - 1) * Math.min(LINE_MAX, run.pitch * LINE_PART)

const slack = p => Math.min(LINE_MAX, p.block.lines[p.from].h * LINE_PART) - (p.spread || 0)
// כמה רווחים בין שורות אפשר להרחיב בקטע. טבלה, תמונה, אות פותחת וכותרת נשארות כמו שהן
const gapsOf = p => {
  const b = p.block
  return b.solid || b.rows || b.cap || b.fig || b.heading ? 0 : p.to - p.from - 1
}
const sum = (list, f) => list.reduce((a, x) => a + f(x), 0)
// דף שער נשאר כמו שהוא
const titled = runs => runs.some(r => r.pieces.some(p => p.block.node?.type.name === 'title_page'))

/** "לשני הצדדים" לגובה (layout.body.vAlign): כל הרווח מתחלק בין השורות ובין הפסקאות, לפי היחס שנבחר
 * @param {any[]} runs @param {number} free @param {{ lines: number, paras: number }} part @returns {number} בכמה הגוף גדל */
export function justifyPage(runs, free, part) {
  if (free < LEAST || titled(runs)) return 0
  // בטורים כל הטורים גדלים יחד, ולכן הרווחים שלהם נספרים לפי הטור שיש בו הכי הרבה
  const groups = []
  runs.forEach((run, i) => {
    const cols = run.columns ? run.columns.filter(c => c.length) : [run.pieces]
    groups.push({
      run,
      cols: cols.map(c => ({ pieces: c, lines: sum(c, gapsOf), paras: c.length - 1 })),
      // הרווח שלפני הרצף עצמו
      before: i && !run.columns ? 1 : 0
    })
  })
  const most = (g, k) => Math.max(...g.cols.map(c => c[k])),
    lines = sum(groups, g => most(g, 'lines')),
    paras = sum(groups, g => most(g, 'paras') + g.before)
  const wl = lines ? part.lines : 0,
    wp = paras ? part.paras : 0,
    all = wl + wp
  if (!all) return 0
  const perLine = lines ? (free * wl) / all / lines : 0,
    perPara = paras ? (free * wp) / all / paras : 0
  let used = 0
  for (const g of groups) {
    const share = most(g, 'lines') * perLine + most(g, 'paras') * perPara
    if (!g.run.columns) {
      g.run.pieces.forEach((p, i) => {
        if (i || g.before) p.lead = perPara
        if (gapsOf(p)) p.spread = perLine
      })
      used += share + g.before * perPara
      continue
    }
    const able = g.cols.map(c => (c.lines && wl) + (c.paras && wp))
    // טור שאין בו מה להרחיב היה נשאר קצר מהאחרים
    if (able.some(a => !a)) continue
    g.cols.forEach((c, i) => {
      const line = c.lines ? (share * wl) / able[i] / c.lines : 0,
        para = c.paras ? (share * wp) / able[i] / c.paras : 0
      c.pieces.forEach((p, k) => {
        if (k) p.lead = para
        if (gapsOf(p)) p.spread = (p.spread || 0) + line
      })
    })
    g.run.height += share
    used += share
  }
  return used
}

/** מחלק עד free פיקסלים ברצפים של הגוף @param {any[]} runs @param {number} free @param {number} line גובה שורה
 * @returns {number} בכמה הגוף גדל */
export function stretchPage(runs, free, line) {
  if (free < LEAST) return 0
  const slots = slotsOf(runs, line),
    total = sum(slots, s => s.most)
  if (!(total > 0)) return 0
  const part = Math.min(1, free / total)
  for (const s of slots) if (s.most > 0) s.add(s.most * part)
  return total * part
}
/** בכמה פיקסלים stretchPage יכול להגדיל את הגוף @param {any[]} runs @param {number} line */
export const stretchRoom = (runs, line) => Math.max(0, sum(slotsOf(runs, line), s => s.most) || 0)

function slotsOf(runs, line) {
  if (titled(runs)) return []
  const slots = []
  let first = true
  for (const run of runs) {
    // הטורים גדלים יחד, כדי שיישארו שווים: כמה שיכול הטור שיש בו הכי פחות שורות
    if (run.columns && run.pitch) slots.push({ most: rowRoom(run), add: px => spreadRows(run, px) })
    else if (run.columns) {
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
  return slots
}
