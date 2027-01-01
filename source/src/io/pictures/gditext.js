// @ts-check
// הטקסט שבתוך EMF ו־WMF: קידוד לפי ערכת התווים של הגופן, וגופני סמלים

/** @type {Record<number, string>} */
const PAGES = {
  ...{ 77: 'macintosh', 128: 'shift_jis', 129: 'euc-kr', 134: 'gbk', 136: 'big5' },
  ...{ 161: 'windows-1253', 162: 'windows-1254', 163: 'windows-1258', 177: 'windows-1255', 178: 'windows-1256' },
  ...{ 186: 'windows-1257', 204: 'windows-1251', 222: 'windows-874', 238: 'windows-1250' }
}
// הקוד של Symbol: אותיות יווניות וסימני חשבון, החל מ־0x20. רווח – אין תו
const SYMBOL_LOW = ' !∀#∃%&∋()∗+,−./0123456789:;<=>?≅ΑΒΧΔΕΦΓΗΙϑΚΛΜΝΟΠΘΡΣΤΥςΩΞΨΖ[∴]⊥_‾αβχδεφγηιϕκλμνοπθρστυϖωξψζ{|}∼'
const SYMBOL_HIGH = '€ϒ′≤⁄∞ƒ♣♦♥♠↔←↑→↓°±″≥×∝∂•÷≠≡≈…⏐⎯↵ℵℑℜ℘⊗⊕∅∩∪⊃⊇⊄⊂⊆∈∉∠∇®©™∏√⋅¬∧∨⇔⇐⇑⇒⇓◊〈®©™∑⎛⎜⎝⎡⎢⎣⎧⎨⎩⎪ 〉∫⌠⎮⌡⎞⎟⎠⎤⎥⎦⎫⎬⎭'

/** @param {number} code */
function symbol(code) {
  // תו אמיתי של Unicode כבר נכתב כמו שהוא
  if (code > 0xff && code >> 8 !== 0xf0) return String.fromCodePoint(code)
  const c = code & 0xff
  return (c >= 0xa0 ? SYMBOL_HIGH[c - 0xa0] : SYMBOL_LOW[c - 0x20]) || ''
}
const isSymbol = font => /^symbol$/i.test(font.face)

/** @param {Uint8Array} bytes @param {{ charset: number, face: string }} font */
export function decodeText(bytes, font) {
  if (isSymbol(font)) return [...bytes].map(symbol).join('')
  return new TextDecoder(PAGES[font.charset] || 'windows-1252').decode(bytes)
}
/** טקסט Unicode: גם בו תווים של גופן סמלים הם קודים של הגופן @param {string} text @param {{ face: string }} font */
export const plainText = (text, font) =>
  isSymbol(font) ? [...text].map(c => symbol(c.codePointAt(0) || 0)).join('') : text

/** האם הטקסט נכתב מימין לשמאל @param {string} text */
export const isRtl = text => /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff]/.test(text)
/** אותיות עם הניקוד והטעמים שעליהן. len – כמה ערכי רוחב שייכים לכל אחת @param {string} text */
export function clusters(text) {
  /** @type {{ text: string, len: number }[]} */
  const out = []
  for (const c of text) {
    const last = out.at(-1)
    if (last && /\p{M}/u.test(c)) {
      last.text += c
      last.len += c.length
    } else out.push({ text: c, len: c.length })
  }
  return out
}
