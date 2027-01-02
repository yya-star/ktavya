// @ts-check
// נוסחה ממסמך Word, כפי שהיא נשמרת בצומת (word_object, ‏math): עץ של רכיבי MathML, שהדפדפן מציג בעצמו. כאן התצוגה שלה
// והנוסח שלה בשורה אחת, למקום שאין בו מבנה

/** רכיב: שם, מאפיינים אם יש, והתוכן @typedef {[string, ...any[]]} Part */
/** parts – כל אחד הוא נוסחה בפני עצמה, והשורה יכולה להישבר ביניהם; own – נוסחה בשורה משלה, והיישור שלה; size – בנקודות
 * @typedef {{ parts: Part[][], own?: string, size?: number }} Formula */

const NS = 'http://www.w3.org/1998/Math/MathML'
// הצומת יכול להגיע מהלוח או מקובץ, ולכן רק מה שרשום כאן נכתב
const TAGS = new Set(
  'mrow mi mn mo mtext mspace mfrac msqrt mroot msub msup msubsup munder mover munderover mmultiscripts mprescripts mtable mtr mtd mphantom'.split(
    ' '
  )
)
const ATTRS = new Set([
  'mathvariant',
  'stretchy',
  'form',
  'linethickness',
  'accent',
  'accentunder',
  'movablelimits',
  'fence',
  'class'
])
const SIDES = ['left', 'right', 'center']
const isAttrs = (/** @type {any} */ x) => !!x && typeof x === 'object' && !Array.isArray(x)
const DEEPEST = 60

/** @param {any} part @param {number} depth @returns {any} */
function spec(part, depth = 0) {
  if (!Array.isArray(part) || !TAGS.has(part[0]) || depth > DEEPEST) return ['mrow']
  const [tag, ...rest] = part,
    given = isAttrs(rest[0]) ? rest.shift() : {},
    attrs = Object.fromEntries(Object.entries(given).filter(([k, v]) => ATTRS.has(k) && typeof v === 'string'))
  return [tag, attrs, ...rest.map(x => (typeof x === 'string' ? x : spec(x, depth + 1)))]
}

/** @param {any} formula @param {string} label @returns {import('prosemirror-model').DOMOutputSpec} */
export function formulaDOM(formula, label) {
  const parts = Array.isArray(formula?.parts) ? formula.parts : [],
    size = Number(formula?.size) || 0,
    own = SIDES.includes(formula?.own) ? formula.own : ''
  return [
    'span',
    {
      class: 'word-object wo-math' + (own ? ' wo-math-' + own : ''),
      contenteditable: 'false',
      role: 'math',
      'aria-label': label,
      title: 'נוסחה',
      ...(size ? { style: 'font-size:' + Math.min(200, size) + 'pt' } : {})
    },
    ...(parts.length
      ? parts.map((/** @type {any[]} */ row) => [
          NS + ' math',
          ...(own ? [{ displaystyle: 'true' }] : []),
          ...[row]
            .flat()
            .filter(Array.isArray)
            .map(x => spec(x))
        ])
      : [label])
  ]
}

const LEAVES = ['mi', 'mn', 'mo', 'mtext']
const SCRIPTS = { msup: ['^'], msub: ['_'], msubsup: ['_', '^'], munderover: ['_', '^'], munder: ['_'], mover: ['^'] }

/** הנוסח בשורה אחת: שבר בלוכסן, חזקה ב־^, וסוגריים רק סביב מה שיותר מתו אחד @param {any} part @returns {string} */
function line(part) {
  if (typeof part === 'string') return part
  if (!Array.isArray(part)) return ''
  const kids = part.slice(1).filter(x => !isAttrs(x)),
    [tag] = part,
    attrs = isAttrs(part[1]) ? part[1] : {},
    all = kids.map(line)
  /** @param {string} text */
  const group = text => ([...text].length > 1 && !/^\([^()]*\)$|^\d+$/.test(text) ? '(' + text + ')' : text)
  if (LEAVES.includes(tag)) return all.join('')
  if (tag === 'mfrac') return group(all[0]) + (attrs.linethickness === '0' ? '¦' : '/') + group(all[1])
  if (tag === 'msqrt') return '√' + group(all.join(''))
  if (tag === 'mroot') return '√(' + all[1] + '&' + all[0] + ')'
  if (attrs.accent || attrs.accentunder) return group(all[0]) + all[1]
  const signs = /** @type {Record<string, string[]>} */ (SCRIPTS)[tag]
  // אחרי הגבולות של סכום או אינטגרל בא הביטוי שלו
  if (signs)
    return (
      all[0] +
      signs.map((sign, i) => (all[i + 1] ? sign + group(all[i + 1]) : '')).join('') +
      (kids[0]?.[0] === 'mo' ? ' ' : '')
    )
  if (tag === 'mmultiscripts') return `(_${group(all[2])}^${group(all[3])})${all[0]}`
  if (tag === 'mtable') return all.join('; ')
  if (tag === 'mtr') return all.join(', ')
  return all.join('')
}

/** @param {Formula} formula */
export const formulaText = formula => formula.parts.flat().map(line).join('').trim()
