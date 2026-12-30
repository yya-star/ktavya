// @ts-check
// צבעי המרקר וצבע הטקסט ב־Word, לשני הכותבים (io/export/docxRuns.js, word/wordmode/write.js) ולקורא (io/docx/read.js).
// ל־w:highlight יש רק שמות קבועים, ולכן צבע שאינו אחד מהם נכתב כהצללת תווים (w:shd), שמקבלת כל צבע.
import { hexColor } from '../doc/colors.js'
import { attr, child } from './docx/parts.js'

// הגוון שבו מוצג כל שם של Word, וחזרה: צבע זהה נכתב בשם
export const HIGHLIGHTS = {
  yellow: '#fff2a8',
  green: '#c8f0c0',
  cyan: '#c4eef5',
  magenta: '#f5c8ef',
  blue: '#c9d8ff',
  red: '#ffc9c9',
  darkYellow: '#efe0a0',
  lightGray: '#e6e6e6',
  darkGray: '#cfcfcf',
  darkGreen: '#bfe0bf',
  darkCyan: '#bfe3e8',
  darkMagenta: '#e8c4e8',
  darkBlue: '#c4cdf0',
  darkRed: '#f0c4c4'
}
const NAMES = new Map(Object.entries(HIGHLIGHTS).map(([name, color]) => [color, name]))

/** ‎RRGGBB לקובץ, או '' כשהערך אינו צבע (בקבצים ישנים נשמר גם rgb(…))
 * @param {unknown} color */
export const wordColor = color => hexColor(color).slice(1).toUpperCase()

/** מוסיף ל־‎w:rPr את צבע הרקע של הטקסט
 * @param {Record<string, string>} r @param {string} color */
export function writeHighlight(r, color) {
  const hex = hexColor(color) || HIGHLIGHTS.yellow,
    name = NAMES.get(hex)
  if (name) r.highlight = `<w:highlight w:val="${name}"/>`
  else r.shd = `<w:shd w:val="clear" w:color="auto" w:fill="${wordColor(hex)}"/>`
}

/** צבע הרקע של ריצה, או null. מרקר מכסה הצללה, כמו ב־Word; לבן הוא "בלי צבע" בקבצים שהודבקו מאתרים
 * @param {any} props */
export function readHighlight(props) {
  const name = attr(child(props, 'highlight'), 'val')
  if (name && Object.hasOwn(HIGHLIGHTS, name)) return HIGHLIGHTS[/** @type {keyof typeof HIGHLIGHTS} */ (name)]
  if (name && name !== 'none') return null
  const shd = child(props, 'shd'),
    fill = attr(shd, 'fill')
  if (!shd || !['clear', null, undefined].includes(attr(shd, 'val')) || !/^[0-9a-f]{6}$/i.test(fill || '')) return null
  return /^f{6}$/i.test(fill || '') ? null : '#' + String(fill).toLowerCase()
}
