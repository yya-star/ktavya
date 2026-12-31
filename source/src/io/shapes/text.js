// @ts-check
// הטקסט שבתוך צורה או תיבת טקסט של Word. ברושם יש עיצוב אחד לכל הטקסט שבצורה: טקסט שמעוצב בכמה צורות,
// או שיש בו טבלה, תמונה, רשימה, נוסחה או הערה, לא נקרא כאן (ואז הוא נכנס לחיבור כטקסט רגיל).
import { alignOf } from '../../word/wordimport.js'
import { attr, child, word } from '../docx/parts.js'

const RICH = [
  ...['tbl', 'drawing', 'pict', 'object', 'numPr', 'oMath', 'sym'],
  ...['footnoteReference', 'endnoteReference', 'commentReference']
]
const SKIP = new Set(['pPr', 'rPr', 'instrText', 'del', 'delText', 'moveFrom', 'Fallback'])
const PLAIN = { tab: ' ', br: '\n', cr: '\n', noBreakHyphen: '\u2011', softHyphen: '\u00ad' }

/** @typedef {{ styles: any, colorOf: (fill: any, style?: any) => string }} ShapeContext styles – wordContext של wordimport.js */

function textOf(node) {
  if (SKIP.has(node.localName)) return ''
  if (word(node, 't')) return node.textContent
  if (PLAIN[node.localName] && word(node.parentNode, 'r')) return PLAIN[node.localName]
  return [...node.children].map(textOf).join('')
}

/** ריצות הפסקה, גם בתוך קישור, שדה או שינוי @returns {Element[]} */
const runsOf = node => [...node.children].flatMap(n => (word(n, 'r') ? [n] : SKIP.has(n.localName) ? [] : runsOf(n)))

/** העיצוב של ריצה, אחרי הסגנונות. לעברית ולשאר האותיות יש ב־Word גופן וגודל נפרדים */
function lookOf(run, para, text, styles) {
  const props = { ...styles.dR },
    own = child(run, 'rPr'),
    style = attr(child(child(para, 'pPr'), 'pStyle'), 'val') || styles.defaultParaId
  for (const id of [style, attr(child(own, 'rStyle'), 'val')])
    for (const s of id ? styles.chain(id) : []) styles.rProps(child(s, 'rPr'), props)
  styles.rProps(own, props)
  const heb = /[\u0590-\u05ff]/.test(text)
  return {
    font: (heb ? props.font : props.fontA) || '',
    size: (heb ? props.size : props.sizeA) || 10,
    bold: !!(heb ? props.bold : props.boldA),
    italic: !!(heb ? props.italic : props.italicA),
    color: props.color,
    more: !!(props.underline || props.strike || props.va || props.bg)
  }
}

function sideOf(p, styles) {
  const props = { ...styles.dP }
  const pPr = child(p, 'pPr')
  for (const s of styles.chain(attr(child(pPr, 'pStyle'), 'val') || styles.defaultParaId))
    styles.pProps(child(s, 'pPr'), props)
  styles.pProps(pPr, props)
  const side = alignOf(props.jc || 'start', !!props.bidi)
  return side === 'justify' ? (props.bidi ? 'right' : 'left') : side
}

// הערך שיש לו הכי הרבה אותיות
const most = items => {
  const sum = new Map()
  for (const [key, n] of items) sum.set(key, (sum.get(key) || 0) + n)
  return [...sum].sort((a, b) => b[1] - a[1])[0]?.[0]
}

/**
 * @param {Element | undefined} box w:txbxContent @param {ShapeContext} ctx
 * @param {boolean} own צורה של רושם: עיצוב מעורב שנעשה ב־Word נקרא לפי רוב הטקסט, כדי שהצורה תישאר צורה
 * @returns {Record<string, any> | null} null – הטקסט לא מתאים לצורה
 */
export function boxText(box, ctx, own) {
  if (!box) return { text: '' }
  if (RICH.some(tag => box.getElementsByTagNameNS('*', tag)[0]) && !own) return null
  const paras = [...box.getElementsByTagNameNS('*', 'p')].filter(p => word(p, 'p')),
    text = paras.map(textOf).join('\n')
  const pieces = paras
    .flatMap(p => runsOf(p).map(run => ({ p, run, t: textOf(run) })))
    .filter(x => x.t.trim())
    .map(x => ({ ...x, n: x.t.trim().length, look: lookOf(x.run, x.p, x.t, ctx.styles) }))
  if (!pieces.length) return { text: own ? text : '' }
  // כשיש עברית היא קובעת: הגודל של לועזית ומספרים נכתב ב־Word בנפרד, ולעתים אינו מעודכן
  const heb = pieces.filter(x => /[\u0590-\u05ff]/.test(x.t)),
    seen = heb.length ? heb : pieces,
    keyOf = ({ size, bold, italic, color }) => JSON.stringify({ size, bold, italic, color }),
    main = most(seen.map(x => [keyOf(x.look), x.n])),
    sides = paras.filter(p => textOf(p).trim()).map(p => /** @type {[string, number]} */ ([sideOf(p, ctx.styles), 1])),
    align = most(sides)
  if (!own && (seen.some(x => keyOf(x.look) !== main || x.look.more) || sides.some(s => s[0] !== align))) return null
  const first = seen.find(x => keyOf(x.look) === main) || seen[0]
  return {
    text: own ? text : text.replace(/^\s*\n|\s+$/g, ''),
    ...JSON.parse(main),
    color: first.look.color === undefined ? undefined : first.look.color || '#000000',
    font: most(seen.map(x => [x.look.font, x.n])),
    align,
    rPr: child(first.run, 'rPr')
  }
}
