// @ts-check
// תבניות של רשימות. רמה של רשימה מתוארת כמו ב־Word, וכך אותו תיאור משמש בעורך, בעימוד, בייצוא, בייבוא ובמסמך Word:
// { fmt, text, start, suff, restart, ind: { start, hang }, jc, bold, size, color, legal }
// fmt – צורת המספר (שמות של Word, ועוד hebg: א׳, י״א). text – התווית, ובה ‎%1 הוא המספר של הרמה הראשונה, ‎%2 של השנייה…
// ind – ביחידות של Word (1/20 נקודה): start המקום של הטקסט, hang כמה לפניו עומד המספר. ערך חסר = ברירת המחדל.
import { gematria, gematriaG } from '../util.js'

/** @typedef {{ start: number, hang: number, first?: number }} ListIndent */
/** @typedef {{ fmt: string, text: string, start?: number, suff?: string, restart?: string | null, ind?: ListIndent,
 *   jc?: string, bold?: boolean | null, font?: string, size?: number | null, color?: string, legal?: boolean }} ListLevel
 * font – רק במסמך Word: הגופן שהיה בקובץ נשמר בו */

export const LEVELS = 9
export const STEP = 360 // ההזחה של כל רמה כשלא נקבעה אחרת

const LETTERS = 'אבגדהוזחטיכלמנסעפצקרשת'
/** האותיות חוזרות: a … z, aa, bb – כמו ב־Word @param {string} letters @param {number} n */
const repeat = (letters, n) => letters[(n - 1) % letters.length].repeat(Math.floor((n - 1) / letters.length) + 1)
/** @type {[number, string][]} */
const ROMAN = [
  [1000, 'M'],
  [900, 'CM'],
  [500, 'D'],
  [400, 'CD'],
  [100, 'C'],
  [90, 'XC'],
  [50, 'L'],
  [40, 'XL'],
  [10, 'X'],
  [9, 'IX'],
  [5, 'V'],
  [4, 'IV'],
  [1, 'I']
]
/** @param {number} n */
function roman(n) {
  let s = ''
  for (const [v, r] of ROMAN)
    while (n >= v) {
      s += r
      n -= v
    }
  return s
}
const LATIN = 'abcdefghijklmnopqrstuvwxyz'

/** צורות המספר, לפי השמות של Word @type {Record<string, { name: string, f: (n: number) => string }>} */
export const NUMBER_FMTS = {
  decimal: { name: '1, 2, 3', f: n => String(n) },
  hebrew1: { name: 'א, ב, ג … יא', f: n => gematria(n) },
  hebg: { name: 'א׳, ב׳, ג׳ … י״א', f: n => gematriaG(n) },
  hebrew2: { name: 'א, ב, ג … כל האותיות', f: n => repeat(LETTERS, n) },
  lowerLetter: { name: 'a, b, c', f: n => repeat(LATIN, n) },
  upperLetter: { name: 'A, B, C', f: n => repeat(LATIN, n).toUpperCase() },
  lowerRoman: { name: 'i, ii, iii', f: n => roman(n).toLowerCase() },
  upperRoman: { name: 'I, II, III', f: n => roman(n) },
  decimalZero: { name: '01, 02, 03', f: n => (n < 10 ? '0' + n : String(n)) },
  none: { name: 'ללא מספר', f: () => '' }
}
/** @param {string} fmt @param {number} n */
export function formatOrdinal(fmt, n) {
  if (fmt === 'bullet') return ''
  if (n < 1 && !/^decimal/.test(fmt)) return fmt === 'none' ? '' : String(n)
  return (NUMBER_FMTS[fmt] || NUMBER_FMTS.decimal).f(n)
}

/** התווית של פריט – כאן בלבד: בעורך, בכל מנועי העימוד, בייצוא ובמסמך Word
 * @param {Record<number, ListLevel>} levels @param {number} level @param {(number | undefined)[]} counts המספר בכל רמה */
export function labelText(levels, level, counts) {
  const own = levels[level]
  if (!own) return ''
  if (own.fmt === 'bullet') return own.text
  return own.text.replace(/%(\d)/g, (_, d) => {
    const k = +d - 1,
      from = levels[k] || own
    return formatOrdinal(own.legal && k < level ? 'decimal' : from.fmt, counts[k] ?? from.start ?? 1)
  })
}

// ---------- הצורות המוכנות ----------
// kind של רשימה ממוספרת ברושם. L הוא הרמה של הרשימה עצמה
/** @type {Record<string, [string, string]>} */
const KINDS = {
  decimal: ['decimal', '%L.'],
  'decimal-paren': ['decimal', '%L)'],
  'decimal-parens': ['decimal', '(%L)'],
  'decimal-dash': ['decimal', '%L-'],
  heb: ['hebrew1', '%L.'],
  'heb-paren': ['hebrew1', '%L)'],
  'heb-parens': ['hebrew1', '(%L)'],
  'heb-g': ['hebg', '%L'],
  alpha: ['lowerLetter', '%L.'],
  'alpha-paren': ['lowerLetter', '%L)'],
  'upper-alpha': ['upperLetter', '%L.'],
  'upper-alpha-paren': ['upperLetter', '%L)'],
  roman: ['lowerRoman', '%L.'],
  'upper-roman': ['upperRoman', '%L.']
}
export const LIST_KINDS = Object.keys(KINDS)
const BULLETS = ['•', '◦', '▪', '–']

/** @param {string} kind @param {number} level @returns {ListLevel} */
export function kindLevel(kind, level) {
  const [fmt, text] = KINDS[kind] || KINDS.decimal
  return { fmt, text: text.replace('%L', '%' + (level + 1)) }
}
/** התבליט הרגיל של כל עומק @param {number} depth @param {number} [cycle] @returns {ListLevel} */
export const bulletLevel = (depth, cycle = BULLETS.length) => ({ fmt: 'bullet', text: BULLETS[depth % cycle] })

const LOOK = /** @type {const} */ (['jc', 'bold', 'size', 'color'])
const plainLook = spec =>
  (spec.suff || 'tab') === 'tab' && !spec.legal && LOOK.every(k => spec[k] == null || spec[k] === '')
/** ה־kind שמתאר את הרמה הזאת בשלמות, או null @param {ListLevel} spec @param {number} level */
export function kindOf(spec, level) {
  if (!plainLook(spec)) return null
  return (
    LIST_KINDS.find(kind => {
      const own = kindLevel(kind, level)
      return own.fmt === spec.fmt && own.text === spec.text
    }) || null
  )
}
/** אותה תווית ואותו עיצוב. ההזחות וההתחלה לא נבדקות @param {ListLevel | null | undefined} a @param {ListLevel | null | undefined} b */
export const sameFormat = (a, b) =>
  !!a &&
  !!b &&
  a.fmt === b.fmt &&
  a.text === b.text &&
  !!a.legal === !!b.legal &&
  (a.suff || 'tab') === (b.suff || 'tab') &&
  LOOK.every(k => (a[k] ?? '') === (b[k] ?? ''))

/** אותה תבנית ברמה אחרת: ‎%1 נעשה ‎%2 וכן הלאה @param {ListLevel} spec @param {number} by @returns {ListLevel} */
export function shiftLevel(spec, by) {
  if (!by || spec.fmt === 'bullet') return { ...spec }
  return {
    ...spec,
    text: spec.text.replace(/%(\d)/g, (_, d) => '%' + Math.max(1, Math.min(LEVELS, +d + by)))
  }
}
/** הרמה הגבוהה ביותר שהתווית מזכירה @param {ListLevel} spec @param {number} level */
export const firstRef = (spec, level) =>
  spec.fmt === 'bullet' ? level : Math.min(level, ...[...spec.text.matchAll(/%(\d)/g)].map(m => +m[1] - 1))

// ב־Word אין צורה עם גרש (א׳): שם הגרש הוא חלק מהתווית
const GERESH = /(%\d)['׳]/
/** @param {ListLevel} spec @returns {ListLevel} */
export const toWord = spec =>
  spec.fmt === 'hebg' ? { ...spec, fmt: 'hebrew1', text: spec.text.replace(/%\d(?!.*%\d)/, '$&׳') } : spec
/** @param {ListLevel} spec @returns {ListLevel} */
export const fromWord = spec =>
  spec.fmt === 'hebrew1' && GERESH.test(spec.text)
    ? { ...spec, fmt: 'hebg', text: spec.text.replace(GERESH, '$1') }
    : spec

// ---------- רשימות מרובות רמות ----------
/** @param {(level: number) => ListLevel} make @param {number} [step] @returns {ListLevel[]} */
const build = (make, step = STEP + 40) =>
  Array.from({ length: LEVELS }, (_, l) => ({ ind: { start: step * (l + 1), hang: step }, ...make(l) }))
const upTo = l => Array.from({ length: l + 1 }, (_, k) => '%' + (k + 1)).join('.')
/** שלוש צורות שחוזרות: עם נקודה, עם סוגר, ובין סוגריים @param {string[]} fmts */
const cycle = fmts => l => ({
  fmt: fmts[l % fmts.length],
  text: ['%L.', '%L)', '(%L)'][Math.floor(l / fmts.length) % 3].replace('%L', '%' + (l + 1))
})
// ברשימה 1.1.1 המספר מתארך מרמה לרמה, ולכן גם המקום שלו
const legalIndent = l => ({ start: 440 + 520 * l + 20 * l * l, hang: 440 + 160 * l })

export const MULTILEVEL = [
  {
    id: 'legal',
    name: 'מספור משפטי: 1, 1.1, 1.1.1',
    levels: build(l => ({ fmt: 'decimal', text: upTo(l), ind: legalIndent(l) }))
  },
  { id: 'num-heb', name: 'מספר, אות, ספרה רומית', levels: build(cycle(['decimal', 'hebrew1', 'lowerRoman'])) },
  { id: 'heb-num', name: 'אות, מספר, אות לטינית', levels: build(cycle(['hebrew1', 'decimal', 'lowerLetter'])) },
  {
    id: 'legal-heb',
    name: 'סעיפים: 1., 1.1., (א), (1)',
    levels: build(l => ({
      fmt: l === 2 || l === 6 ? 'hebrew1' : l === 4 ? 'lowerRoman' : 'decimal',
      text: l < 2 ? upTo(l) + '.' : '(%' + (l + 1) + ')',
      ind: { start: [440, 1020, 1520][l] ?? 1520 + 480 * (l - 2), hang: [440, 580, 500][l] ?? 480 }
    }))
  },
  { id: 'bullets', name: 'תבליטים בכל רמה', levels: build(l => bulletLevel(l, 3)) }
]

// ---------- בדיקת ערכים ----------
const numberIn = (v, min, max) =>
  v != null && v !== '' && Number.isFinite(+v) ? Math.round(Math.max(min, Math.min(max, +v))) : null
/** @type {WeakMap<object, ListLevel[] | null>} */
const cleaned = new WeakMap()

/** הערכים באים מקובץ או מהדבקה ונכנסים ל־CSS ול־XML, ולכן רק ערכים מוכרים עוברים @param {any} raw @returns {ListLevel} */
function cleanLevel(raw) {
  const fmt = raw?.fmt === 'bullet' || Object.hasOwn(NUMBER_FMTS, raw?.fmt) ? raw.fmt : 'decimal',
    /** @type {ListLevel} */
    out = { fmt, text: String(raw?.text ?? (fmt === 'bullet' ? '•' : '')).slice(0, 60) },
    start = numberIn(raw?.start, 0, 9999),
    size = numberIn((raw?.size || 0) * 2, 2, 400)
  if (start != null && start !== 1) out.start = start
  if (['space', 'nothing'].includes(raw?.suff)) out.suff = raw.suff
  if (raw?.restart === '0') out.restart = '0'
  if (raw?.ind && numberIn(raw.ind.start, 0, 1) != null)
    out.ind = { start: numberIn(raw.ind.start, -4000, 12000) || 0, hang: numberIn(raw.ind.hang, -4000, 8000) || 0 }
  if (['center', 'end'].includes(raw?.jc)) out.jc = raw.jc
  if (typeof raw?.bold === 'boolean') out.bold = raw.bold
  if (raw?.size && size) out.size = size / 2
  if (/^#[0-9a-f]{6}$/i.test(raw?.color)) out.color = raw.color.toLowerCase()
  if (raw?.legal === true) out.legal = true
  return out
}
/** @param {any} raw @returns {ListLevel[] | null} */
export function cleanLevels(raw) {
  if (!Array.isArray(raw) || !raw.length) return null
  let out = cleaned.get(raw)
  if (out === undefined) cleaned.set(raw, (out = raw.slice(0, LEVELS).map(cleanLevel)))
  return out
}

// ---------- לפני המספר, אחריו, והרמות שמעליו ----------
/** @param {ListLevel} spec @param {number} level @returns {{ pre: string, post: string, up: boolean, exact: boolean }}
 * exact – התווית בנויה בדיוק כך, ואפשר להרכיב אותה מחדש בלי לשנות אותה */
export function splitText(spec, level) {
  const m = /^([^%]*)((?:%\d\.)*)%(\d)([^%]*)$/.exec(spec.text)
  if (!m) return { pre: '', post: '', up: false, exact: !spec.text }
  const parts = { pre: m[1], post: m[4], up: !!m[2] },
    own = +m[3] - 1 === level
  return { ...parts, exact: own && joinText(parts, level) === spec.text }
}
/** @param {{ pre: string, post: string, up: boolean }} parts @param {number} level @param {ListLevel[]} [levels] רמה של
 * תבליט אינה נכללת במספר של הרמות שמתחתיה */
export function joinText({ pre, post, up }, level, levels) {
  const refs = Array.from({ length: level + 1 }, (_, k) => k).filter(
    k => k === level || (up && !['bullet', 'none'].includes(levels?.[k]?.fmt || ''))
  )
  // האחוז שמור לציון המספר
  const plain = s => s.replace(/%/g, '')
  return plain(pre) + refs.map(k => '%' + (k + 1)).join('.') + plain(post)
}
