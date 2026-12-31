// @ts-check
// סוגי הקו התחתון, כמו ב־Word: השם בתפריט, המראה, והסוג המקביל ב־Word וב־RTF. הסימון עצמו – doc/runfx.js.
// קו־נקודה וגלי כפול אינם קיימים ב־CSS: הראשון הוא דוגמה שחוזרת בתחתית השורה, והשני – שני קווים גליים זה מתחת לזה.
// "מילים בלבד" אינו חל על רווחים: הסימון יורד מהם (editor/wordunderline.js), ולכן הוא נראה אותו דבר בכל תצוגה.

export const UNDERLINES = [
  ['', 'יחיד'],
  ['words', 'מילים בלבד'],
  ['double', 'כפול'],
  ['thick', 'עבה'],
  ['dotted', 'מנוקד'],
  ['dashed', 'מקווקו'],
  ['dotdash', 'קו־נקודה'],
  ['wavy', 'גלי'],
  ['wavydouble', 'גלי כפול']
]
export const WORDS_ONLY = 'words'

const CSS_STYLE = { double: 'double', dotted: 'dotted', dashed: 'dashed', wavy: 'wavy', wavydouble: 'wavy' }
/** קו, רווח, נקודה ורווח; הצבע נכנס פעמיים @param {string} ink */
const dotDash = ink =>
  'text-decoration:none;print-color-adjust:exact;-webkit-print-color-adjust:exact;background:linear-gradient(90deg,' +
  `${ink} 50%,transparent 50% 68%,${ink} 68% 82%,transparent 82%) 0 calc(100% - .06em)/.6em .07em repeat-x`

/** @param {string | null} kind @param {string | null} color */
function lineStyle(kind, color) {
  if (kind === 'dotdash') return dotDash(color || 'currentColor')
  const s = []
  if (kind && CSS_STYLE[kind]) s.push('text-decoration-style:' + CSS_STYLE[kind])
  if (kind === 'thick') s.push('text-decoration-thickness:.12em')
  if (kind === 'wavydouble') s.push('text-decoration-thickness:.04em')
  if (color) s.push('text-decoration-color:' + color)
  return s.join(';')
}

/** @param {{ kind: string | null, color: string | null }} attrs @returns {any} */
export function underlineDom({ kind, color }) {
  if (!kind && !color) return ['u', 0]
  const attrs = { 'data-u': kind || null, 'data-uc': color || null, style: lineStyle(kind, color) || null }
  if (kind !== 'wavydouble') return ['u', attrs, 0]
  const second = `text-decoration:underline wavy ${color || 'currentColor'} .04em;text-underline-offset:.3em`
  return ['u', attrs, ['span', { style: second }, 0]]
}

/** הסוג ב־Word (w:u) @type {Record<string, string>} */
export const TO_WORD = {
  words: 'words',
  double: 'double',
  thick: 'thick',
  dotted: 'dotted',
  dashed: 'dash',
  dotdash: 'dotDash',
  wavy: 'wave',
  wavydouble: 'wavyDouble'
}
/** @type {Record<string, string>} */
export const FROM_WORD = {
  ...Object.fromEntries(Object.entries(TO_WORD).map(([kind, name]) => [name, kind])),
  dottedHeavy: 'dotted',
  dashedHeavy: 'dashed',
  dashLong: 'dashed',
  dashLongHeavy: 'dashed',
  dashDotHeavy: 'dotdash',
  dotDotDash: 'dotdash',
  dashDotDotHeavy: 'dotdash',
  wavyHeavy: 'wavy'
}
/** @type {Record<string, string>} */
export const TO_RTF = {
  single: 'ul',
  words: 'ulw',
  double: 'uldb',
  thick: 'ulth',
  dotted: 'uld',
  dashed: 'uldash',
  dotdash: 'uldashd',
  wavy: 'ulwave',
  wavydouble: 'ululdbwave'
}

/** הטקסט בעיצוב הזה, כשהרווחים בלי קו של "מילים בלבד"
 * @param {import('prosemirror-model').Schema} schema @param {string} text @param {readonly import('prosemirror-model').Mark[]} marks */
export function markedText(schema, text, marks) {
  const line = marks.find(m => m.type.name === 'underline' && m.attrs.kind === WORDS_ONLY)
  if (!line || !/\s/.test(text)) return text ? [schema.text(text, marks)] : []
  const plain = line.removeFromSet(marks)
  return (text.match(/\s+|\S+/g) || []).map(part => schema.text(part, /\s/.test(part) ? plain : marks))
}
