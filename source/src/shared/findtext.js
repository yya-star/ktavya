// © רושם
// @ts-check
// חיפוש כמו ב־Word בטקסט רציף: תווים כלליים, כל הקודים, קידומת וסיומת, התעלמות מרווחים וצורות מילה.
// מקבל טקסט ומחזיר מקומות בו. איך המסמך הופך לטקסט, ואיך מקום בטקסט הופך למקום במסמך – של כל תוכנה (docs/shared-libs.md).
import { hasCode, codeMatches, plainPattern, wildItems, wildNeeds, PatternError } from './findcodes.js'
import { wildMatcher } from './findwild.js'
import { wordFinder } from './findforms.js'

export { hasCode }

/** @typedef {import('./findcodes.js').Chars} Chars */
/** @typedef {{ nikud?: boolean, punct?: boolean, space?: boolean, controls?: boolean, cs?: boolean, finals?: boolean, word?: boolean,
 *  prefix?: boolean, suffix?: boolean, wild?: boolean, forms?: boolean, sounds?: boolean }} Options
 * nikud, punct, space – להתעלם מהם; controls: false – להתעלם מתווי כיווניות; finals – אות סופית כרגילה; cs – להבחין ברישיות */

export const NIKUD = /[\u0591-\u05bd\u05bf\u05c1\u05c2\u05c4\u05c5\u05c7]/
const FINALS = { ך: 'כ', ם: 'מ', ן: 'נ', ף: 'פ', ץ: 'צ' }
const CONTROLS = /[\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/
const SPACES = /[ \t\u00a0]/
const PUNCT = /[.,;:!?()\[\]{}"'״׳\-–—־…]/
const LETTER = /[\p{L}\p{M}\p{N}_]/u

/** הטקסט כפי שהחיפוש רואה אותו, ולכל תו בו – מקומו בטקסט המקורי @param {string} str @param {Options} o */
export function normalize(str, o) {
  let out = ''
  /** @type {number[]} */
  const map = []
  for (let i = 0; i < str.length; i++) {
    let c = str[i]
    if (o.nikud && NIKUD.test(c)) continue
    if (o.punct && PUNCT.test(c)) continue
    if (o.space && SPACES.test(c)) continue
    if (o.controls === false && CONTROLS.test(c)) continue
    if (!o.cs) c = c.toLowerCase()
    if (o.finals) c = FINALS[c] || c
    out += c
    for (let j = 0; j < c.length; j++) map.push(i)
  }
  return { out, map }
}

/** מילה שלמה, תחילת מילה או סוף מילה @param {string} text @param {number} a @param {number} b @param {Options} o */
export function edgesOk(text, a, b, o) {
  const before = a > 0 && LETTER.test(text[a - 1]),
    after = b < text.length && LETTER.test(text[b])
  return !((o.word || o.prefix) && before) && !((o.word || o.suffix) && after)
}

/** הסבר לתבנית שגויה, או '' @param {string} q @param {Options} o @param {Chars} chars */
export function patternProblem(q, o, chars) {
  if (!o.wild || !q) return ''
  try {
    wildMatcher(wildItems(q, chars))
    return ''
  } catch (e) {
    return e instanceof PatternError ? e.message : 'התבנית לא תקינה'
  }
}

/** @typedef {{ from: number, to: number, groups?: ([number, number] | null)[] }} Found */

/** חיפוש אחד, לכל הטקסטים של החיבור. הפונקציה שחוזרת מוצאת בטקסט אחד; null – אין מה לחפש, או שהתבנית שגויה.
 * בתבנית רחבה מדי החיפוש עצמו זורק PatternError
 * @param {string} q @param {Options} opts @param {Chars} chars @returns {((text: string) => Found[]) | null} */
export function textFinder(q, opts, chars) {
  if (patternProblem(q, opts, chars)) return null
  // בתבנית כל תו נחשב, כמו ב־Word. ניקוד בטקסט לא מפריע, אלא אם הוא כתוב בתבנית
  /** @type {Options} */
  const o = opts.wild ? { nikud: opts.nikud && !NIKUD.test(q), cs: true, controls: opts.controls } : { ...opts }
  // קוד של סימן ניקוד או של רווח מחפש את הסימן עצמו, ולכן אי אפשר להתעלם ממנו
  if (codeMatches(q, NIKUD)) o.nikud = false
  if (/\^[wst]/.test(q)) o.space = false
  const words = !opts.wild && (opts.forms || opts.sounds) ? wordFinder(q, opts) : null
  /** @type {(text: string, from: number) => any} */
  let next = () => null
  if (opts.wild) next = wildMatcher(wildItems(q, chars))
  else if (!words) {
    const src = plainPattern(q, s => normalize(s, o).out, chars)
    if (!src) return null
    const re = new RegExp(src, 'gud' + (o.cs ? '' : 'i'))
    next = (text, from) => {
      re.lastIndex = from
      return re.exec(text)?.indices || null
    }
  }
  const needs = opts.wild ? wildNeeds(q, chars) : []
  // סוף הטווח כולל את סימני הניקוד שאחרי האות האחרונה
  const withNikud = (text, to) => {
    if (o.nikud) while (to < text.length && NIKUD.test(text[to])) to++
    return to
  }
  return text => {
    if (words) return words(text).map(([a, b]) => ({ from: a, to: withNikud(text, b) }))
    const { out, map } = normalize(text, o)
    if (needs.some(c => !out.includes(c))) return []
    /** @returns {[number, number]} */
    const range = (a, b) => {
      if (a < b) return [map[a], withNikud(text, map[b - 1] + 1)]
      const p = a < out.length ? map[a] : map[a - 1] + 1
      return [p, p]
    }
    /** @type {Found[]} */
    const found = []
    let m,
      from = 0
    while (from <= out.length && (m = next(out, from))) {
      const [a, b] = m[0]
      if (a === b) {
        // תו מחוץ לטווח הבסיסי (סמל) תופס שני מקומות, וחיפוש מאמצע שלו חוזר לתחילתו
        from = a + ((out.codePointAt(a) || 0) > 0xffff ? 2 : 1)
        continue
      }
      from = b
      // כשמתעלמים מרווחים, גבולות המילה נבדקים בטקסט המקורי
      if (!opts.wild && !(o.space ? edgesOk(text, map[a], map[b - 1] + 1, opts) : edgesOk(out, a, b, opts))) continue
      const [i, j] = range(a, b)
      found.push({ from: i, to: j, groups: m.slice(1).map(g => g && range(g[0], g[1])) })
    }
    return found
  }
}
