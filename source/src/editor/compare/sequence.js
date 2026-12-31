// @ts-check
// המשותף לשתי סדרות של מילים: הסדרה המשותפת ה"כבדה" ביותר, כשמילה שווה יותר מרווח ומסימן פיסוק.
import { uniquePairs } from '../../doc/matchblocks.js'

/** light – רווח או פיסוק @typedef {{ key: string, light?: boolean }} Item */

const TABLE = 400000 // עד כמה זוגות משווים בטבלה מלאה; פסקה ארוכה יותר מתחלקת קודם לפי מילים שמופיעות בה פעם אחת
const WORD = 16

/** @param {Item[]} a @param {Item[]} b @param {number} a0 @param {number} a1 @param {number} b0 @param {number} b1
 * @param {[number, number][]} out */
function table(a, b, a0, a1, b0, b1, out) {
  const n = a1 - a0,
    w = b1 - b0 + 1
  if (!n || w === 1 || n * w > TABLE * 20) return
  const best = new Uint32Array((n + 1) * w)
  for (let i = n - 1; i >= 0; i--)
    for (let j = w - 2; j >= 0; j--) {
      const k = i * w + j,
        item = a[a0 + i]
      best[k] = Math.max(
        best[k + w],
        best[k + 1],
        item.key === b[b0 + j].key ? best[k + w + 1] + (item.light ? 1 : WORD) : 0
      )
    }
  for (let i = 0, j = 0; i < n && j < w - 1;) {
    const k = i * w + j,
      item = a[a0 + i]
    if (item.key === b[b0 + j].key && best[k] === best[k + w + 1] + (item.light ? 1 : WORD))
      out.push([a0 + i++, b0 + j++])
    else if (best[k + w] >= best[k + 1]) i++
    else j++
  }
}

/** @param {Item[]} a @param {Item[]} b @returns {[number, number][]} זוגות של מקומות שווים, בסדר עולה */
export function commonItems(a, b) {
  /** @type {[number, number][]} */
  const out = []
  let start = 0,
    endA = a.length,
    endB = b.length
  while (start < endA && start < endB && a[start].key === b[start].key) out.push([start, start++])
  while (endA > start && endB > start && a[endA - 1].key === b[endB - 1].key) {
    endA--
    endB--
  }
  if ((endA - start) * (endB - start) <= TABLE) table(a, b, start, endA, start, endB, out)
  else {
    const keys = (list, end) => list.slice(start, end).map(item => (item.light ? null : item.key))
    let i = start,
      j = start
    for (const [x, y] of uniquePairs(keys(a, endA), keys(b, endB))) {
      table(a, b, i, start + x, j, start + y, out)
      out.push([start + x, start + y])
      i = start + x + 1
      j = start + y + 1
    }
    table(a, b, i, endA, j, endB, out)
  }
  while (endA < a.length) out.push([endA++, endB++])
  return out
}

/** רצף של שינויים ושל מה שנשאר: a0–a1 בראשונה ו־b0–b1 בשנייה
 * @typedef {{ same: boolean, a0: number, a1: number, b0: number, b1: number }} Run */

/** @param {Item[]} a @param {Item[]} b @returns {Run[]} */
export function runsOf(a, b) {
  /** @type {Run[]} */
  const runs = []
  const push = (same, a0, a1, b0, b1) => {
    if (a0 === a1 && b0 === b1) return
    const last = runs.at(-1)
    if (last?.same === same) Object.assign(last, { a1, b1 })
    else runs.push({ same, a0, a1, b0, b1 })
  }
  let i = 0,
    j = 0
  for (const [x, y] of [...commonItems(a, b), [a.length, b.length]]) {
    push(false, i, x, j, y)
    if (x < a.length) push(true, x, x + 1, y, y + 1)
    i = x + 1
    j = y + 1
  }
  return whole(runs, a)
}

/** רווח או פסיק בודד שנשאר בין שתי החלפות נכנס להחלפה, כדי שמשפט שהוחלף לא יתפורר למילים
 * @param {Run[]} runs @param {Item[]} a */
function whole(runs, a) {
  const swapped = run => run && !run.same && run.a1 > run.a0 && run.b1 > run.b0
  /** @type {Run[]} */
  const out = []
  runs.forEach((run, i) => {
    const last = out.at(-1)
    const thin = run.same && swapped(last) && swapped(runs[i + 1]) && a.slice(run.a0, run.a1).every(item => item.light)
    if (last && !last.same && (thin || !run.same)) Object.assign(last, { a1: run.a1, b1: run.b1 })
    else out.push({ ...run })
  })
  return out
}
