// @ts-check
// צבעים של ציורים ב־Word: צבע ישיר, צבע של ערכת הנושא עם הבהרה או הכהיה, וצבע בשם.
import { fromWordColor } from '../../doc/colors.js'

const NAMED = { black: '000000', white: 'ffffff', red: 'ff0000', blue: '0000ff', green: '008000', yellow: 'ffff00' }
// ערכת הנושא הרגילה של Office, לקובץ שאין בו ערכה
const OFFICE = {
  ...{ dk1: '000000', lt1: 'ffffff', dk2: '44546a', lt2: 'e7e6e6', accent1: '4472c4', accent2: 'ed7d31' },
  ...{ accent3: 'a5a5a5', accent4: 'ffc000', accent5: '5b9bd5', accent6: '70ad47', hlink: '0563c1', folHlink: '954f72' }
}
const ALIAS = { tx1: 'dk1', bg1: 'lt1', tx2: 'dk2', bg2: 'lt2' }
const COLOR = /^(srgbClr|schemeClr|sysClr|prstClr)$/

const get = (node, name) => node.getAttributeNS(node.namespaceURI, name) || node.getAttribute(name) || ''
const toRgb = hex => [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16))
const toHex = rgb =>
  '#' +
  rgb
    .map(v =>
      Math.round(Math.max(0, Math.min(255, v)))
        .toString(16)
        .padStart(2, '0')
    )
    .join('')

// שינוי הבהירות (lumMod, lumOff) נעשה ב־HSL: היחס בין הערוצים נשמר
/** @param {number[]} rgb @param {number} mod @param {number} off */
function light([r = 0, g = 0, b = 0], mod, off) {
  const [hi, lo] = [Math.max(r, g, b) / 255, Math.min(r, g, b) / 255],
    l = (hi + lo) / 2,
    s = hi === lo ? 0 : (hi - lo) / (1 - Math.abs(2 * l - 1)),
    next = Math.max(0, Math.min(1, l * mod + off)),
    chroma = (1 - Math.abs(2 * next - 1)) * s,
    base = next - chroma / 2
  return [r, g, b].map(v => (hi === lo ? next : base + (chroma * (v / 255 - lo)) / (hi - lo)) * 255)
}

/** שינוי הבהירות של צבע אחד, כמו ב־Word @param {string} hex בלי # @param {number} mod @param {number} off */
export const lightness = (hex, mod, off) =>
  toHex(light(toRgb(hex), mod, off))
    .slice(1)
    .toUpperCase()

function changed(node, hex) {
  let rgb = toRgb(hex)
  const part = name => {
    const n = [...node.children].find(c => c.localName === name)
    return n ? Number(get(n, 'val')) / 100000 : null
  }
  const [mod, off, shade, tint, alpha] = ['lumMod', 'lumOff', 'shade', 'tint', 'alpha'].map(part)
  if (mod != null || off != null) rgb = light(rgb, mod ?? 1, off ?? 0)
  if (shade != null) rgb = rgb.map(v => v * shade)
  if (tint != null) rgb = rgb.map(v => 255 - (255 - v) * tint)
  // שקיפות: הצבע כפי שהוא נראה על דף לבן
  if (alpha != null && node.namespaceURI.includes('drawingml')) rgb = rgb.map(v => 255 - (255 - v) * alpha)
  return toHex(rgb)
}

/** @param {Element | null} theme word/theme/theme1.xml */
export function colorReader(theme) {
  /** @type {Record<string, string>} */
  const scheme = { ...OFFICE }
  for (const slot of theme?.getElementsByTagNameNS('*', 'clrScheme')[0]?.children || []) {
    const c = slot.firstElementChild,
      hex = c && (get(c, 'lastClr') || get(c, 'val'))
    if (fromWordColor(hex)) scheme[slot.localName] = hex
  }
  /** צבע המילוי, או '' כשאין צבע. מילוי מדורג – הצבע הראשון שלו
   * @param {Element | null | undefined} fill @param {Element | null} [style] הצבע של הסגנון, במקום phClr */
  return function colorOf(fill, style = null) {
    const node = fill && [fill, ...fill.getElementsByTagName('*')].find(n => COLOR.test(n.localName))
    if (!node) return ''
    const name = get(node, 'val')
    if (name === 'phClr') return style ? colorOf(style) : ''
    const hex =
      node.localName === 'schemeClr'
        ? scheme[ALIAS[name] || name]
        : node.localName === 'prstClr'
          ? NAMED[name]
          : get(node, 'lastClr') || name
    return fromWordColor(hex) ? changed(node, hex) : ''
  }
}
