// @ts-check
// תווי תבליט מגופני סמלים – לתווים רגילים. טבלה נפרדת לכל גופן (אותו קוד הוא סימן אחר ב־Symbol וב־Wingdings)
/** @type {Record<number, string>} */
const SYMBOL_FONT = {
  0xb7: '•',
  0xa8: '♦',
  0xe0: '◊',
  0x2a: '∗',
  0xb0: '°',
  0xd7: '⋅',
  0xa7: '♣',
  0xa9: '♥',
  0xaa: '♠',
  0xae: '→',
  0xde: '⇒',
  0xab: '↔',
  0x2d: '−',
  0xbe: '⎯',
  0x6f: 'ο',
  0xc4: '⊗',
  0xc5: '⊕',
  0xf0: '◊'
}
/** @type {Record<number, string>} */
const WINGDINGS = {
  0xa7: '▪',
  0xd8: '➢',
  0x76: '❖',
  0xfc: '✔',
  0xfb: '✘',
  0xa8: '◻',
  0xe0: '➔',
  0x6e: '■',
  0x71: '❑',
  0x75: '◆',
  0xa1: '○',
  0x9f: '•',
  0x6c: '●',
  0xf0: '⇨',
  0xe8: '➔',
  0xd7: '⮘',
  0x77: '⬥',
  0x6f: '□',
  0x70: '◼',
  0x73: '⧫',
  0x74: '⧫',
  0x9e: '·',
  0xfe: '☑',
  0xa4: '◉',
  0xa5: '◎',
  0x4a: '☺',
  0x3e: '✇',
  0xc4: '⮚',
  0xdc: '⮙'
}
/** @type {Record<number, string>} */
const SYMBOL_BULLETS = {
  0xb7: '•',
  0xa7: '▪',
  0xd8: '➢',
  0x76: '❖',
  0xfc: '✔',
  0xa8: '◻',
  0xe0: '➔',
  0x2a: '✱',
  0xe2: '➢',
  0xc2: '➢',
  0xb0: '◆'
}
/** @param {string} text @param {string} [font] */
export function bulletChar(text, font) {
  if (!text) return ''
  const c = text.codePointAt(0) || 0
  const f = font || ''
  const table = /^symbol$/i.test(f) ? SYMBOL_FONT : /wingdings/i.test(f) ? WINGDINGS : null
  if (c >= 0xf000 && c <= 0xf0ff) return (table || SYMBOL_BULLETS)[c - 0xf000] || '•'
  if (table && c < 0x100) return table[c] || (c === 0x6f ? '◦' : '•')
  if (/^courier/i.test(f) && text === 'o') return '◦'
  return text
}
