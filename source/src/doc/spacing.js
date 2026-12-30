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
// טעמים; ועם הניקוד – גם הנקודות, הדגש, השורוק והקמץ הקטן. המקף, הפסק וסוף הפסוק נשארים
const TEAMIM = /[\u0591-\u05AF]/g,
  POINTS = /[\u0591-\u05BD\u05BF\u05C1\u05C2\u05C4\u05C5\u05C7]/g
/** @type {WeakMap<Text, number>} */
const lengths = new WeakMap()
/** כמה תווים יש לטקסט הזה בחיבור, גם כשהטעמים או הניקוד לא מוצגים @param {Text} t */
export const lengthInDoc = t => lengths.get(t) ?? t.data.length
/** מסיר טעמים או ניקוד מהטקסט שבאלמנט @param {Element} el @param {string | undefined} points @returns {Element} */
export function stripPoints(el, points) {
  if (!points) return el
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
  for (let t; (t = /** @type {Text | null} */ (walk.nextNode()));) {
    lengths.set(t, t.data.length)
    t.data = t.data.replace(points === 'none' ? POINTS : TEAMIM, '')
  }
  return el
}
/** ערך תקין, או null כשהוא הרגיל @param {any} v */
export const cleanWordSpace = v => {
  const n = Math.round(+v)
  return !v || !Number.isFinite(n) || n === 100 ? null : Math.max(WORD_SPACE[0], Math.min(WORD_SPACE[1], n))
}
// ריווח "יחיד" של Word הוא 1.2 מגודל הגופן. בסגנונות (lh) ובפסקאות של חיבור רושם המכפיל הוא מגודל הגופן;
// בפסקה של מסמך Word (lineHeight) נשמר המכפיל של Word עצמו, כמו בקובץ, ולכן קריאה וכתיבה לא משנות אותו.
export const SINGLE_LINE = 1.2
/** כמה מגודל הגופן שווה יחידה אחת של lineHeight בפסקה @param {any} meta */
export const lineUnit = meta => (meta?.word ? SINGLE_LINE : 1)
/** מכפיל של Word למכפיל מגודל הגופן, ובחזרה @param {number} w */
export const wordToLh = w => Math.round(w * SINGLE_LINE * 1000) / 1000
/** @param {number} lh */
export const lhToWord = lh => Math.round((lh / SINGLE_LINE) * 100) / 100
/** גובה השורה ב־CSS: לפי הפסקה (--lhm), ואם אין – לפי הסגנון @param {number} size @param {number} lh @param {any} meta */
export const lineCss = (size, lh, meta) =>
  meta?.word
    ? `line-height:calc(${size}pt * ${SINGLE_LINE} * var(--lhm, ${Math.round((lh / SINGLE_LINE) * 10000) / 10000}))`
    : `line-height:calc(${size}pt * var(--lhm, ${lh}))`
/** גובה שורה בנקודות, כדי לקבוע רווח בין פסקאות בשורות
 * @param {{ size?: number | null, lh?: number | null, exact?: number | null }} a */
export const linePoints = ({ size, lh, exact }) => exact || (size || 12) * (lh || 1.4)

/** ריווח השורות של פסקה לסגנון שלה @param {any} st @param {any} a מאפייני הפסקה @param {any} meta */
export function lineToStyle(st, a, meta) {
  const points = a.lineExact || a.lineMin
  if (points) {
    if (st.word) st.lineExact = points
    else if (st.size) st.lh = Math.round((points / st.size) * 1000) / 1000
  } else if (a.lineHeight) {
    st.lh = Math.round(a.lineHeight * lineUnit(meta) * 1000) / 1000
    delete st.lineExact
  }
}
