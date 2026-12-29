// @ts-check
// מרווחים בין אותיות ובין מילים, לפסקה, לסגנון ולמדור של ביאורים.
// track – ריווח אותיות באלפיות em. הרווח שבין המילים גדל או קטן יחד איתו (פי שניים), כדי שהמילים יישארו נפרדות.
// wordSpace – הרווח שבין המילים באחוזים מהרווח הרגיל (null = 100), בלי לגעת באותיות
const SPACE = 0.25 // הרווח הרגיל ברוב הגופנים, ב־em
export const WORD_SPACE = [50, 300]
export const TRACK = [-100, 500]

/** @param {{ track?: number | null, wordSpace?: number | null }} a @returns {string[]} */
export function spacingCss({ track, wordSpace }) {
  const out = []
  if (track) out.push('letter-spacing:' + track / 1000 + 'em')
  const words = (track || 0) / 500 + ((wordSpace || 100) / 100 - 1) * SPACE
  if (track || (wordSpace && wordSpace !== 100)) out.push('word-spacing:' + Math.round(words * 10000) / 10000 + 'em')
  return out
}
/** ערך תקין, או null כשהוא הרגיל @param {any} v */
export const cleanWordSpace = v => {
  const n = Math.round(+v)
  return !v || !Number.isFinite(n) || n === 100 ? null : Math.max(WORD_SPACE[0], Math.min(WORD_SPACE[1], n))
}
/** גובה שורה בנקודות, כדי לקבוע רווח בין פסקאות בשורות
 * @param {{ size?: number | null, lh?: number | null, exact?: number | null }} a */
export const linePoints = ({ size, lh, exact }) => exact || (size || 12) * (lh || 1.4)
