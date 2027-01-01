// © רושם
// @ts-check
// התאמה של רשימה לטקסט לפי הסדר. ספרייה משותפת: לא תלויה בעורך, במסמך או בדפדפן (docs/shared-libs.md).
// מנוע אחד לכל הדרכים: ביאורים לפי הדיבור המתחיל (io/codes/match.js) והערות לפי הסימן שהוקלד (typednotes.js)

/**
 * לכל איבר ברשימה – המקום שלו, כך שהסדר נשמר והציון של כולם יחד הוא הגבוה ביותר; null – לא נמצא לו מקום
 * @param {Map<number, number>[]} options לכל איבר: המקומות האפשריים, והציון של כל אחד (יותר מאפס)
 * @param {number} n כמה מקומות יש
 * @returns {{ at: number | null, score: number }[]}
 */
export function inOrder(options, n) {
  /** @type {Map<number, number>[]} מאיפה הגיעו; מקום שאינו רשום – האיבר לא הותאם שם */
  const back = []
  // best[j] – הציון הטוב ביותר כשהאיבר האחרון שנמצא עומד במקום j-1
  let best = new Float64Array(n + 1).fill(-Infinity)
  best[0] = 0
  const spots = new Float64Array(n + 1)
  for (const option of options) {
    const next = best.slice(),
      from = new Map()
    for (const [i, s] of option) spots[i + 1] = s
    let run = 0
    for (let j = 0; j <= n; j++) {
      if (best[j] > best[run]) run = j
      const s = spots[j]
      if (s && best[run] + s > next[j]) {
        next[j] = best[run] + s
        from.set(j, run)
      }
    }
    for (const i of option.keys()) spots[i + 1] = 0
    back.push(from)
    best = next
  }
  let j = 0
  for (let i = 1; i <= n; i++) if (best[i] > best[j]) j = i
  /** @type {{ at: number | null, score: number }[]} */
  const out = new Array(options.length)
  for (let k = options.length - 1; k >= 0; k--) {
    const from = back[k].get(j)
    out[k] = from === undefined ? { at: null, score: 0 } : { at: j - 1, score: options[k].get(j - 1) || 0 }
    if (from !== undefined) j = from
  }
  return out
}
