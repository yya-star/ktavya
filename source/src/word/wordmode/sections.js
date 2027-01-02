// @ts-check
// מאפייני המקטעים (w:sectPr) של מסמך Word, כטקסט
import { twips, twipsToMm } from '../../io/ooxml.js'

// מה שבא אחרי הגבולות ומספרי השורות במאפייני המקטע
const AFTER =
  /<w:(?:pgNumType|cols|formProt|vAlign|noEndnote|titlePg|textDirection|bidi|rtlGutter|docGrid|printerSettings|sectPrChange)\b|<\/w:sectPr>/

/** עובר על כל המקטעים לפי הסדר. גרסה קודמת של מקטע (sectPrChange) היא בסוף המקטע ולא מקטע בעצמה
 * @param {string} xml @param {(section: string, index: number) => string} change */
export function eachSection(xml, change) {
  let index = 0
  return xml.replace(/<w:sectPr\b[^>]*?(?:\/>|>[\s\S]*?<\/w:sectPr>)/g, section => {
    const whole = section.endsWith('/>') ? section.slice(0, -2) + '></w:sectPr>' : section,
      cut = whole.search(/<w:sectPrChange\b/)
    return cut < 0
      ? change(whole, index++)
      : change(whole.slice(0, cut) + '</w:sectPr>', index++).slice(0, -11) + whole.slice(cut)
  })
}
/** מחליף את הגבולות או את מספרי השורות של מקטע; xml ריק – מסיר
 * @param {string} section @param {'pgBorders' | 'lnNumType'} name @param {string} xml */
export function setInSection(section, name, xml) {
  const plain = section.replace(new RegExp(`<w:${name}\\b[^>]*?(?:/>|>[\\s\\S]*?</w:${name}>)`), '')
  if (!xml) return plain
  // מספרי השורות אחרי הגבולות
  const at = name === 'pgBorders' ? plain.search(new RegExp('<w:lnNumType\\b|' + AFTER.source)) : plain.search(AFTER)
  return plain.slice(0, at) + xml + plain.slice(at)
}
/** איפה מתחיל המקטע האחרון שלפני המקום הזה, ולא הגרסה הקודמת שבתוכו. ‎-1 כשאין @param {string} xml @param {number} [before] */
export function lastSection(xml, before = xml.length) {
  const at = xml.lastIndexOf('<w:sectPr', before),
    change = at < 0 ? -1 : xml.lastIndexOf('<w:sectPrChange', at)
  return change < 0 || xml.lastIndexOf('</w:sectPrChange>', at) > change ? at : xml.lastIndexOf('<w:sectPr', change - 1)
}

// הסדר שבו Word דורש את מאפייני המקטע
const ORDER = (
  'headerReference footerReference footnotePr endnotePr type pgSz pgMar paperSrc pgBorders lnNumType pgNumType cols formProt ' +
  'vAlign noEndnote titlePg textDirection bidi rtlGutter docGrid printerSettings sectPrChange'
).split(' ')
const tagOf = (/** @type {string} */ name) => new RegExp(`<w:${name}\\b[^>]*?(?:/>|>[\\s\\S]*?</w:${name}>)`)
/** @param {string} tag @param {string} name */
const attrOf = (tag, name) => new RegExp(`\\bw:${name}="([^"]*)"`).exec(tag)?.[1]

/** מחליף מאפיין של המקטע, או מסיר אותו כש־xml ריק. בגרסה הקודמת של המקטע (sectPrChange) לא נוגעים
 * @param {string} section @param {string} name @param {string} xml */
function put(section, name, xml) {
  return eachSection(section, own => {
    const plain = own.replace(tagOf(name), ''),
      after = ORDER.slice(ORDER.indexOf(name) + 1).join('|'),
      at = plain.search(new RegExp(`<w:(?:${after})\\b|</w:sectPr>`))
    return plain.slice(0, at) + xml + plain.slice(at)
  })
}
/** התג של מאפיין, בלי הגרסה הקודמת של המקטע @param {string} section @param {string} name */
function readTag(section, name) {
  let tag = ''
  eachSection(section, own => {
    tag = tagOf(name).exec(own)?.[0] || ''
    return own
  })
  return tag
}

/** טורים ברוחב שווה. gap – הרווח במ״מ ו־rule – קו ביניהם; בלעדיהם נשאר מה שהיה
 * @param {string} section @param {{ n: number, gap?: number, rule?: boolean }} columns */
export function withColumns(section, { n, gap, rule }) {
  const tag = readTag(section, 'cols'),
    now = columnsOf(section),
    space = gap != null && Math.abs(gap - now.gap) > 0.04 ? twips(gap) : spaceOf(tag),
    line = rule ?? now.rule,
    attrs = (/^<w:cols\b([^>]*?)\/?>/.exec(tag)?.[1] || '')
      .replace(/\sw:(?:num|space|sep|equalWidth)="[^"]*"/g, '')
      .trim()
  const own = [n > 1 && `w:num="${n}"`, line && 'w:sep="1"', `w:space="${space}"`, attrs].filter(Boolean)
  return put(section, 'cols', `<w:cols ${own.join(' ')}/>`)
}
/** הרווח שבין הטורים, ב־twips. בטורים לא שווים הוא כתוב בכל טור @param {string} tag */
const spaceOf = tag => {
  const own = uneven(tag) && /<w:col\b[^>]*>/.exec(tag)?.[0]
  return Number(attrOf(own || tag, 'space') ?? 720) || 0
}
const uneven = (/** @type {string} */ tag) =>
  /<w:col\b/.test(tag) && /^(?:0|false|off)$/.test(attrOf(/^<[^>]*>/.exec(tag)?.[0] || '', 'equalWidth') || '')

const STARTS = { page: '', continuous: 'continuous', even: 'evenPage', odd: 'oddPage' }
/** איך המקטע מתחיל @param {string} section @param {keyof typeof STARTS} start */
export const withStart = (section, start) => put(section, 'type', STARTS[start] && `<w:type w:val="${STARTS[start]}"/>`)
/** @param {string} section @returns {string} nextPage, continuous, evenPage, oddPage, nextColumn */
export const startOf = section => attrOf(readTag(section, 'type'), 'val') || 'nextPage'

/** מספור העמודים של המקטע, בשמות של Word @param {string} section */
export function numbersOf(section) {
  const tag = readTag(section, 'pgNumType'),
    start = attrOf(tag, 'start')
  return { fmt: attrOf(tag, 'fmt') || 'decimal', start: start == null ? null : Number(start) }
}
/** start – null: ממשיך מהמקטע הקודם. מספר הפרק, אם יש, נשאר
 * @param {string} section @param {{ fmt?: string, start: number | null }} numbers */
export function withNumbers(section, { fmt, start }) {
  const tag = readTag(section, 'pgNumType')
  let attrs = (/^<w:pgNumType\b([^>]*?)\/?>/.exec(tag)?.[1] || '').trim()
  const set = (/** @type {string} */ name, /** @type {string} */ value) => {
    const plain = attrs.replace(new RegExp(`\\s*\\bw:${name}="[^"]*"`), '').trim()
    attrs = value ? `w:${name}="${value}" ${plain}`.trim() : plain
  }
  set('start', start == null ? '' : String(start))
  // ספרות רגילות הן ברירת המחדל של Word
  if (fmt && fmt !== (attrOf(tag, 'fmt') || 'decimal')) set('fmt', fmt === 'decimal' ? '' : fmt)
  return put(section, 'pgNumType', attrs && `<w:pgNumType ${attrs}/>`)
}
/** בלי הגרסה הקודמת שבמעקב: מקטע חדש לא היה קיים בה @param {string} section */
export const withoutChange = section =>
  section.replace(/<w:sectPrChange\b[\s\S]*<\/w:sectPrChange>|<w:sectPrChange\b[^>]*\/>/, '')

const REFERENCE = /<w:(header|footer)Reference\b[^>]*>/g
/** ההפניות לכותרות שכתובות במקטע עצמו: סוג ← התג @param {string} section @returns {Map<string, string>} */
export function headsOf(section) {
  const own = section.split('<w:sectPrChange')[0]
  return new Map([...own.matchAll(REFERENCE)].map(m => [m[1] + ':' + (attrOf(m[0], 'type') || 'default'), m[0]]))
}
/** @param {string} section @param {string[]} tags */
export const withHeads = (section, tags) =>
  tags.length ? section.replace(/^<w:sectPr\b[^>]*>/, open => open + tags.join('')) : section

/** @param {string} section @returns {{ n: number, gap: number, rule: boolean }} */
export function columnsOf(section) {
  const tag = readTag(section, 'cols'),
    n = uneven(tag) ? (tag.match(/<w:col\b/g) || []).length : Number(attrOf(tag, 'num'))
  return {
    n: Math.max(1, n || 1),
    gap: twipsToMm(spaceOf(tag)),
    rule: /^(?:1|true|on)$/.test(attrOf(tag, 'sep') || '')
  }
}
