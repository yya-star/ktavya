// @ts-check
// התאמת קטעים בין שני מסמכים שאין להם מזהים משותפים (קובץ Word, או חיבור שנכתב מחדש): קודם קטעים זהים, ובמה שנשאר
// ביניהם – לפי המילים המשותפות, בלי לשנות את הסדר. לדוח ההשוואה (io/archive.js) ולהשוואה במסמך (editor/compare).

/** kind – רק קטעים מאותו סוג מתאימים זה לזה @typedef {{ text: string, note?: boolean, kind?: string }} Unit */

const LIKE = 0.5 // חלק המילים המשותפות שממנו שני קטעים הם אותו קטע שנערך
const LIMIT = 60000 // כמה זוגות נבדקים בין שני קטעים זהים; מעבר לזה – רק בסביבה הקרובה
const NEAR = 6

const kindOf = unit => unit.kind ?? (unit.note ? 'n' : 'b')
const words = text => text.replace(/\p{M}/gu, '').match(/[\p{L}\p{N}]+/gu) || []
/** @param {Set<string>} a @param {Set<string>} b */
function likeness(a, b) {
  if (!a.size || !b.size) return 0
  let same = 0
  for (const w of a.size < b.size ? a : b) if ((a.size < b.size ? b : a).has(w)) same++
  return (2 * same) / (a.size + b.size)
}

/** החלק של המילים המשותפות, מ־0 עד 1 @param {string} a @param {string} b */
export const similarity = (a, b) => likeness(new Set(words(a)), new Set(words(b)))

/** איברים שמופיעים פעם אחת בכל צד, בסדר עולה בשני הצדדים. null – איבר שלא נחשב
 * @param {(string | null)[]} a @param {(string | null)[]} b @returns {[number, number][]} */
export function uniquePairs(a, b) {
  const seen = list => {
    const at = new Map()
    list.forEach((key, i) => {
      if (key != null) at.set(key, at.has(key) ? -1 : i)
    })
    return at
  }
  const inB = seen(b)
  const pairs = [...seen(a)].filter(([key, i]) => i >= 0 && inB.get(key) >= 0).map(([key, i]) => [i, inB.get(key)])
  // תת־הסדרה העולה הארוכה ביותר לפי הצד השני
  /** @type {number[]} */
  const tails = [],
    back = Array(pairs.length).fill(-1)
  pairs.forEach(([, j], k) => {
    let lo = 0,
      hi = tails.length
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (pairs[tails[mid]][1] < j) lo = mid + 1
      else hi = mid
    }
    if (lo) back[k] = tails[lo - 1]
    tails[lo] = k
  })
  const out = []
  for (let k = tails.at(-1) ?? -1; k >= 0; k = back[k]) out.push(pairs[k])
  return /** @type {[number, number][]} */ (out.reverse())
}

/** @param {Unit[]} a @param {Unit[]} b @returns {[number, number][]} זוגות של מקומות, בסדר עולה */
export function matchBlocks(a, b) {
  const sets = list => list.map(u => new Set(words(u.text)))
  const A = sets(a),
    B = sets(b)
  const like = (i, j) => (kindOf(a[i]) !== kindOf(b[j]) ? 0 : a[i].text === b[j].text ? 1 : likeness(A[i], B[j]))
  const out = []
  /** בין שני קטעים זהים: ההתאמה שבה סכום הדמיון הגדול ביותר */
  const between = (a0, a1, b0, b1) => {
    const n = a1 - a0,
      m = b1 - b0
    if (!n || !m) return
    const wide = n * m > LIMIT
    const score = (i, j) => {
      if (wide && Math.abs(i / n - j / m) * Math.max(n, m) > NEAR) return 0
      const s = like(a0 + i, b0 + j)
      return s >= LIKE ? s : 0
    }
    const w = m + 1,
      best = new Float32Array((n + 1) * w)
    for (let i = n - 1; i >= 0; i--)
      for (let j = m - 1; j >= 0; j--) {
        const s = score(i, j)
        best[i * w + j] = Math.max(best[(i + 1) * w + j], best[i * w + j + 1], s ? s + best[(i + 1) * w + j + 1] : 0)
      }
    for (let i = 0, j = 0; i < n && j < m;) {
      const s = score(i, j)
      if (s && Math.abs(best[i * w + j] - (s + best[(i + 1) * w + j + 1])) < 1e-4) out.push([a0 + i++, b0 + j++])
      else if (best[(i + 1) * w + j] >= best[i * w + j + 1]) i++
      else j++
    }
  }
  const keys = list => list.map(u => (u.text.trim() ? kindOf(u) + '\n' + u.text : null))
  let i = 0,
    j = 0
  for (const [x, y] of [...uniquePairs(keys(a), keys(b)), [a.length, b.length]]) {
    between(i, x, j, y)
    if (x < a.length) out.push([x, y])
    i = x + 1
    j = y + 1
  }
  return /** @type {[number, number][]} */ (out)
}
