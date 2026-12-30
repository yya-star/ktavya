// @ts-check
// גבולות פסקה לפי צד, כמו ב־Word (w:pBdr): קו נפרד לימין, לשמאל, למעלה, למטה ובין פסקאות – סגנון, עובי, צבע ומרחק.
// נשמר במאפיין edges כמחרוזת "side=style,width,color,space|…" (עובי ומרחק בנקודות), או 'none' – בלי גבול גם כשיש בסגנון.
// style הוא השם של Word (single, double, dotted…), כך שגם קו שאין לו מקבילה בדפדפן חוזר לקובץ כמו שהיה.
// הערכים הישנים (border: box/top/bottom/topbottom – doc/paraframe.js) ממשיכים להיקרא ולהיראות כמו קודם.
import { okColor, toWordColor } from './colors.js'

/** @typedef {{ style: string, width: number, color: string, space: number }} Edge */
/** @typedef {Record<string, Edge>} Edges */

export const SIDES = ['top', 'left', 'bottom', 'right', 'between'] // לפי הסדר של CT_PBdr
export const BOX = ['top', 'left', 'bottom', 'right']
export const AUTO = 'auto'
export const LINE_STYLES = [
  ['single', 'קו רציף'],
  ['double', 'כפול'],
  ['dotted', 'נקודות'],
  ['dashed', 'מקווקו'],
  ['wave', 'גלי']
]
/** עובי קו בנקודות, כמו ברשימה של Word – לפסקה, לטבלה ולעמוד */
export const LINE_WIDTHS = [0.25, 0.5, 0.75, 1, 1.5, 2.25, 3, 4.5, 6]
const OLD_SIDES = { box: BOX, top: ['top'], bottom: ['bottom'], topbottom: ['top', 'bottom'] }
const OLD_COLOR = '#444444'

const within = (v, min, max, usual) => (Number.isFinite(+v) ? Math.min(max, Math.max(min, +v)) : usual)
/** ערכים תקינים בלבד: הם נכנסים ל־CSS ול־XML @param {Partial<Edge>} e @returns {Edge} */
export const cleanEdge = e => ({
  style: /^[a-z]{1,30}$/i.test(e.style || '') ? String(e.style) : 'single',
  width: within(e.width, 0.25, 12, 0.5),
  color: okColor(e.color, AUTO),
  space: within(e.space, 0, 31, 1)
})
/** הקו הרגיל של Word בצד הזה: חצי נקודה, במרחק נקודה מלמעלה ומלמטה וארבע מהצדדים @param {string} side @param {Partial<Edge>} [line] */
export const newEdge = (side, line = {}) =>
  cleanEdge({ style: 'single', width: 0.5, color: AUTO, ...line, space: side === 'left' || side === 'right' ? 4 : 1 })

/** @param {any} text @returns {Edges} */
export function parseEdges(text) {
  /** @type {Edges} */
  const out = {}
  for (const part of String(text || '').split('|')) {
    const [side, line] = part.split('=')
    if (!SIDES.includes(side) || !line) continue
    const [style, width, color, space] = line.split(',')
    out[side] = cleanEdge({ style, width: Number(width), color, space: Number(space) })
  }
  return out
}
/** @param {Edges} edges @returns {string | null} */
export const formatEdges = edges =>
  SIDES.filter(s => edges[s])
    .map(s => {
      const { style, width, color, space } = cleanEdge(edges[s])
      return `${s}=${style},${width},${color},${space}`
    })
    .join('|') || null

/** הגבולות של פסקה, לפי צד: החדשים, הישנים, או אלה של הסגנון (st; בסגנון של Word – רשומה לכל צד)
 * @param {any} attrs @param {any} [st] @returns {Edges} */
export function edgesOf(attrs, st) {
  if (attrs.edges) return parseEdges(attrs.edges)
  if (!attrs.border && !st?.word && st?.edges) return parseEdges(st.edges)
  const kind = attrs.border || (st && !st.word && st.border)
  if (typeof kind === 'string' && OLD_SIDES[kind]) {
    const color = attrs.borderColor || st?.borderColor || OLD_COLOR,
      space = kind === 'box' ? 4 : 1
    return Object.fromEntries(OLD_SIDES[kind].map(s => [s, cleanEdge({ style: 'single', width: 0.75, color, space })]))
  }
  if (!st?.word || !st.border) return {}
  const names = { solid: 'single' }
  return Object.fromEntries(
    Object.entries(st.border).map(([side, b]) => [
      side,
      cleanEdge({ style: names[b.style] || b.style, width: b.w, color: b.color, space: b.space })
    ])
  )
}

// ---------- תצוגה ----------
const CSS_STYLES = /** @type {Array<[RegExp, string]>} */ ([
  [/wave/i, 'wave'],
  [/double|triple|thin|thick./i, 'double'],
  [/dash/i, 'dashed'],
  [/dot/i, 'dotted']
])
export const cssStyle = name => CSS_STYLES.find(([re]) => re.test(name))?.[1] || 'solid'
const DOUBLE_MIN = 2.25 // נקודות: קו כפול צר מזה נראה כקו אחד
const WAVE = 2.5
const cssWidth = ({ style, width }) => {
  const kind = cssStyle(style)
  return kind === 'double' ? Math.max(DOUBLE_MIN, width * 3) : kind === 'wave' ? Math.max(WAVE, width) : width
}
const cssColor = c => (c === AUTO ? 'currentColor' : c)
const lineCss = e => `${cssWidth(e)}pt ${cssStyle(e.style).replace('wave', 'solid')} ${cssColor(e.color)}`

// קו גלי אפשרי רק כתמונת מסגרת אחת לכל הצדדים; כשיש גם קו אחר הגלי מוצג רציף
function waveCss(edges) {
  const lines = BOX.map(s => edges[s]).filter(Boolean)
  if (!lines.length || !lines.every(e => cssStyle(e.style) === 'wave')) return []
  const color = lines[0].color === AUTO ? '%23000' : lines[0].color.replace('#', '%23'),
    path = 'M0 3q1.5-4 3 0t3 0 3 0 3 0 3 0 3 0M0 15q1.5-4 3 0t3 0 3 0 3 0 3 0 3 0',
    turned = `<g transform='matrix(0 1 1 0 0 0)'><path d='${path}'/></g>`,
    image = `<svg xmlns='http://www.w3.org/2000/svg' width='18' height='18' fill='none' stroke='${color}'><path d='${path}'/>${turned}</svg>`
  return [`border-image:url("data:image/svg+xml,${image}") 6 round`]
}

/** הצהרות CSS של הגבולות @param {string} value המאפיין edges @returns {string[]} */
export function edgesCss(value) {
  if (value === 'none') return ['border:none', 'padding:0']
  const edges = parseEdges(value)
  return [
    ...BOX.filter(s => edges[s]).flatMap(s => [`border-${s}:${lineCss(edges[s])}`, `padding-${s}:${edges[s].space}pt`]),
    ...waveCss(edges)
  ]
}
/** הקו שבין שתי פסקאות שיש להן אותם גבולות @param {Edges} edges */
export const betweenCss = edges =>
  edges.between
    ? [`border-top:${lineCss(edges.between)}`, `padding-top:${edges.between.space}pt`]
    : ['border-top:none', 'padding-top:0']

// ---------- Word ----------
/** @param {string} value המאפיין edges @returns {string} */
export function edgesXml(value) {
  const edges = parseEdges(value),
    none = value === 'none'
  const sides = SIDES.filter(s => (none ? s !== 'between' : edges[s])).map(s => {
    if (none) return `<w:${s} w:val="nil"/>`
    const { style, width, color, space } = edges[s]
    return `<w:${s} w:val="${style}" w:sz="${Math.round(width * 8)}" w:space="${Math.round(space)}" w:color="${toWordColor(color) || AUTO}"/>`
  })
  return sides.length ? `<w:pBdr>${sides.join('')}</w:pBdr>` : ''
}
/** קריאת w:pBdr: קווים שהערך border מתאר בשלמות חוזרים אליו, וכל השאר – ל־edges
 * @param {Element} box @param {(e: any, name: string) => any} child @param {(e: any, name: string) => any} attr */
export function readEdges(box, child, attr) {
  /** @type {Edges} */
  const edges = {}
  let cleared = false
  for (const [name, side] of [...SIDES.map(s => [s, s]), ['start', 'right'], ['end', 'left']]) {
    const e = child(box, name),
      style = attr(e, 'val')
    if (!e || edges[side]) continue
    if (!style || style === 'nil' || style === 'none') {
      cleared = true
      continue
    }
    edges[side] = cleanEdge({
      style,
      width: (Number(attr(e, 'sz')) || 4) / 8,
      color: '#' + (attr(e, 'color') || ''),
      space: Number(attr(e, 'space')) || 0
    })
  }
  const old = oldKind(edges)
  if (old) return old
  const text = formatEdges(edges)
  return text ? { edges: text } : cleared ? { edges: 'none' } : {}
}
function oldKind(edges) {
  const sides = Object.keys(edges),
    color = edges[sides[0]]?.color
  for (const [kind, names] of Object.entries(OLD_SIDES)) {
    if (names.length !== sides.length || color === AUTO) continue
    const space = kind === 'box' ? 4 : 1
    if (names.every(s => edges[s] && formatEdges({ top: edges[s] }) === `top=single,0.75,${color},${space}`))
      return { border: kind, ...(color === OLD_COLOR ? {} : { borderColor: color }) }
  }
  return null
}
