// @ts-check
// סגנונות תמונה מוכנים: מסגרת, פינות וצל יחד. בחירת סגנון לא משנה גודל, חיתוך או צבע.
import { cleanPicture } from './picturefx.js'

const base = { line: '', lineW: 1, lineC: '#000000', round: 0, shadow: '' }
/** @type {Array<{ id: string, name: string, look: typeof base }>} */
export const PICTURE_STYLES = [
  { id: 'none', name: 'בלי מסגרת', look: base },
  { id: 'thin', name: 'קו דק', look: { ...base, line: 'solid', lineW: 0.75 } },
  { id: 'frame', name: 'מסגרת כפולה', look: { ...base, line: 'double', lineW: 4.5 } },
  { id: 'thick', name: 'מסגרת עבה', look: { ...base, line: 'solid', lineW: 6 } },
  { id: 'rounded', name: 'פינות מעוגלות', look: { ...base, round: 9 } },
  { id: 'shadow', name: 'צל', look: { ...base, shadow: 'br' } },
  { id: 'matte', name: 'שוליים לבנים', look: { ...base, line: 'solid', lineW: 7, lineC: '#ffffff', shadow: 'all' } },
  { id: 'card', name: 'כרטיס', look: { ...base, line: 'solid', lineW: 0.75, lineC: '#a6a6a6', round: 6, shadow: 'br' } }
]

/** הסגנון של תמונה, או '' כשהמראה שלה אחר @param {any} a */
export function styleOf(a) {
  const p = cleanPicture(a)
  // צבע ועובי של קו שלא קיים לא משנים
  const same = look => Object.keys(base).every(k => p[k] === look[k] || (!p.line && !look.line && /^line[WC]$/.test(k)))
  return PICTURE_STYLES.find(s => same(s.look))?.id || ''
}

/** תיקוני צבע מוכנים (הרשימה "צבע" של Word) @type {Array<[string, string, { tone?: string, bright?: number, contrast?: number }]>} */
export const PICTURE_TONES = [
  ['', 'צבע מקורי', {}],
  ['gray', 'גווני אפור', { tone: 'gray' }],
  ['bw', 'שחור־לבן', { tone: 'bw' }],
  ['sepia', 'ספיה', { tone: 'sepia' }],
  ['wash', 'דהוי', { bright: 70, contrast: -70 }]
]
export const PLAIN_TONE = { tone: '', bright: 0, contrast: 0 }
