// @ts-check
// העיצוב של טבלה ב־Word: גבולות, רקע, שוליים, כיוון וסגנון. בטבלה חדשה נכתב המראה המלא של כל תא, כדי שייראה אותו
// דבר בכל תוכנה; בטבלה שנפתחה מ־Word מתעדכן רק מה שהשתנה ברושם.
import { cleanPad, EDGES, GRID_LINE, readLine, same, SIDES } from '../../doc/tableedges.js'
import { LOOKS, readLook } from '../../doc/tablelooks.js'
import { property } from './docxprops.js'
import { TWIPS_PER_MM } from '../ooxml.js'

// שמות הצדדים ב־Word. left ו־right שם הם ההתחלה והסוף לפי כיוון הטבלה
const NAMES = { top: 'top', start: 'left', bottom: 'bottom', end: 'right', down: 'tl2br', up: 'tr2bl' }
export const lineXml = (tag, value) => {
  const line = readLine(value)
  return line
    ? `<w:${tag} w:val="${line.style}" w:sz="${Math.round(line.width * 8)}" w:space="0" w:color="${line.color.slice(1).toUpperCase()}"/>`
    : `<w:${tag} w:val="nil"/>`
}

// הקווים שיש בכל צורת גבולות (data-borders בעורך)
const TABLE_SIDES = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV']
const BORDER_SIDES = {
  all: TABLE_SIDES,
  outer: ['top', 'left', 'bottom', 'right'],
  inner: ['insideH', 'insideV'],
  horiz: ['top', 'bottom', 'insideH'],
  none: []
}
const tableBorders = kind =>
  '<w:tblBorders>' +
  TABLE_SIDES.map(side => lineXml(side, (BORDER_SIDES[kind] || BORDER_SIDES.all).includes(side) && GRID_LINE)).join(
    ''
  ) +
  '</w:tblBorders>'

const margins = (tag, pad) => {
  const mm = cleanPad(pad)
  return mm
    ? `<w:${tag}>` +
        SIDES.map((side, i) => `<w:${NAMES[side]} w:w="${Math.round(mm[i] * TWIPS_PER_MM)}" w:type="dxa"/>`).join('') +
        `</w:${tag}>`
    : ''
}
const TURN = { down: 'tbRl', up: 'btLr' }
const direction = turn => (TURN[turn] ? `<w:textDirection w:val="${TURN[turn]}"/>` : '')
const indentXml = mm => (mm ? `<w:tblInd w:w="${Math.round(mm * TWIPS_PER_MM)}" w:type="dxa"/>` : '')

// align הוא המקום בעמוד: null – ימין. ב־Word הצד הוא לפי כיוון הטבלה
const jc = ({ align, dir }) => {
  const side = align === 'center' ? 'center' : (align === 'end') === (dir === 'ltr') ? '' : 'end'
  return side && `<w:jc w:val="${side}"/>`
}

// ---------- טבלה חדשה ----------
export const LOOK_STYLE = 'RoshemTable_'
export const lookOfStyle = id => (id?.startsWith(LOOK_STYLE) ? id.slice(LOOK_STYLE.length) : null)
/** הסגנונות ש־Word צריך להכיר כדי לזכור איזה סגנון נבחר לטבלה. המראה עצמו כתוב בתאים */
export function lookStyles(doc) {
  const used = new Set()
  doc.descendants(n => {
    if (n.type.name === 'table') used.add(readLook(n.attrs.look)?.look)
    return n.type.name !== 'table'
  })
  return LOOKS.filter(look => used.has(look))
    .map(
      ({ id, name }) =>
        `<w:style w:type="table" w:customStyle="1" w:styleId="${LOOK_STYLE + id}"><w:name w:val="רושם – ${name}"/><w:uiPriority w:val="99"/><w:tblPr><w:tblCellMar><w:left w:w="108" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>`
    )
    .join('')
}

// השם והביט של כל חלק ב־tblLook, ובאילו מהם ערך דלוק אומר "בלי"
/** @type {Record<string, [string, number, boolean?]>} */
export const LOOK_FLAGS = {
  header: ['firstRow', 0x20],
  total: ['lastRow', 0x40],
  first: ['firstColumn', 0x80],
  last: ['lastColumn', 0x100],
  rows: ['noHBand', 0x200, true],
  cols: ['noVBand', 0x400, true]
}
function lookXml(parts) {
  let bits = 0,
    out = ''
  for (const [part, [name, bit, off]] of Object.entries(LOOK_FLAGS)) {
    const on = parts.has(part) !== !!off
    if (on) bits |= bit
    out += ` w:${name}="${on ? 1 : 0}"`
  }
  return `<w:tblLook w:val="${bits.toString(16).toUpperCase().padStart(4, '0')}"${out}/>`
}

/** מאפייני הטבלה, לפי הסדר ש־Word דורש. named – במסמך יש הגדרה לסגנון (lookStyles) */
export function newTableProps({ attrs }, sizes, named) {
  const style = readLook(attrs.look)
  return (
    '<w:tblPr>' +
    (style && named ? `<w:tblStyle w:val="${LOOK_STYLE + style.look.id}"/>` : '') +
    (attrs.dir === 'ltr' ? '' : '<w:bidiVisual/>') +
    sizes.width +
    jc(attrs) +
    (attrs.align ? '' : indentXml(attrs.indent)) +
    (style && !attrs.borders ? '' : tableBorders(attrs.borders)) +
    sizes.layout +
    margins('tblCellMar', attrs.pad) +
    (style && named ? lookXml(style.parts) : '') +
    '</w:tblPr>'
  )
}
/** גבולות התא @param {any} cell @param {any} face המראה המחושב (doc/tableface.js), או undefined בטבלה רגילה */
export function cellBorders({ attrs: { edges } }, face) {
  if (!face) return ''
  const own = EDGES.flatMap(side =>
    face.lines[side] || edges?.[side] ? lineXml(NAMES[side], face.lines[side] || edges[side]) : []
  )
  return '<w:tcBorders>' + own.join('') + '</w:tcBorders>'
}
export const cellMargins = ({ attrs }) => margins('tcMar', attrs.pad)
export const cellDirection = ({ attrs }) => direction(attrs.turn)

/** הפסקה עם האותיות של סגנון הטבלה (מודגש, צבע), בכל מקום שלא נקבע בו עיצוב אחר */
export function inked(paragraph, face) {
  if (!face?.ink && !face?.bold) return paragraph
  const { marks } = paragraph.type.schema
  const added = [face.bold && marks.bold.create(), face.ink && marks.color.create({ color: face.ink })].filter(m => m)
  const content = []
  paragraph.forEach(n => {
    const missing = n.isText ? added.filter(m => !m.type.isInSet(n.marks)) : []
    content.push(missing.length ? n.mark(missing.reduce((set, m) => m.addToSet(set), n.marks)) : n)
  })
  return paragraph.type.create(paragraph.attrs, content, paragraph.marks)
}

// ---------- טבלה שנפתחה מ־Word ----------
const AFTER_LOOK = 'tblLook|tblCaption|tblDescription'
const AFTER_BORDERS = 'shd|tblLayout|tblCellMar|' + AFTER_LOOK
const AFTER_INDENT = 'tblBorders|' + AFTER_BORDERS
const AFTER_JC = 'tblCellSpacing|tblInd|' + AFTER_INDENT
const AFTER_BIDI = 'tblStyleRowBandSize|tblStyleColBandSize|tblW|jc|' + AFTER_JC

/** restyle – הסגנון, או המקום של החלקים שלו, השתנה (docxtable.js) */
export function patchTableLook(pr, original, { attrs }, restyle = false) {
  const put = (tag, value, after) => (pr = property(pr, 'tblPr', tag, value, after))
  if (!same(original.dir, attrs.dir)) put('bidiVisual', attrs.dir === 'ltr' ? '' : '<w:bidiVisual/>', AFTER_BIDI)
  if (!same(original.align, attrs.align) || !same(original.dir, attrs.dir)) put('jc', jc(attrs), AFTER_JC)
  if (!same(original.indent, attrs.indent)) put('tblInd', indentXml(attrs.indent), AFTER_INDENT)
  if (restyle) {
    const style = readLook(attrs.look)
    put('tblStyle', style ? `<w:tblStyle w:val="${LOOK_STYLE + style.look.id}"/>` : '', '(?!tblPr\\b)[a-zA-Z]+')
    put('tblLook', style ? lookXml(style.parts) : '', 'tblCaption|tblDescription|tblPrChange')
    put('tblBorders', style && !attrs.borders ? '' : tableBorders(attrs.borders), AFTER_BORDERS)
  } else if (attrs.face && !same(original.face?.parts, attrs.face.parts))
    put('tblLook', lookXml(new Set(attrs.face.parts)), 'tblCaption|tblDescription|tblPrChange')
  if (!restyle && !same(original.borders, attrs.borders)) put('tblBorders', tableBorders(attrs.borders), AFTER_BORDERS)
  if (!same(original.pad, attrs.pad)) put('tblCellMar', margins('tblCellMar', attrs.pad), AFTER_LOOK)
  return pr
}

const CELL_END = 'tcFitText|vAlign|hideMark|headers|cellIns|cellDel|cellMerge'
const AFTER_CELL_BORDERS = 'shd|noWrap|tcMar|textDirection|' + CELL_END
const AFTER_EDGE = {
  top: 'left|start|bottom|right|end|insideH|insideV|tl2br|tr2bl',
  start: 'bottom|right|end|insideH|insideV|tl2br|tr2bl',
  bottom: 'right|end|insideH|insideV|tl2br|tr2bl',
  end: 'insideH|insideV|tl2br|tr2bl',
  down: 'tr2bl',
  up: 'none'
}
/** @param {string} xml tcPr @param {any} was מה שנקרא מהקובץ: edges, pad, turn @param {any} attrs @param {boolean} reset צורת
 * הגבולות של כל הטבלה השתנתה, ולכן קווים שהיו רשומים בתאים אינם תקפים */
export function patchCellLook(xml, was, attrs, reset) {
  if (reset || !same(was.edges, attrs.edges)) {
    let borders = /<w:tcBorders\b[^>]*>[\s\S]*?<\/w:tcBorders>/.exec(xml.split('<w:tcPrChange', 1)[0])?.[0] || ''
    for (const side of EDGES) {
      const now = attrs.edges?.[side]
      if (!(reset && SIDES.includes(side)) && same(was.edges?.[side], now)) continue
      const tag =
        new RegExp(`<w:${NAMES[side]}\\b`).test(borders) || !/<w:(start|end)\b/.test(borders) ? NAMES[side] : side
      borders = property(borders, 'tcBorders', tag, now ? lineXml(tag, now) : '', AFTER_EDGE[side])
    }
    xml = property(xml, 'tcPr', 'tcBorders', borders, AFTER_CELL_BORDERS)
  }
  if (!same(was.pad, attrs.pad))
    xml = property(xml, 'tcPr', 'tcMar', margins('tcMar', attrs.pad), 'textDirection|' + CELL_END)
  if (!same(was.turn, attrs.turn)) xml = property(xml, 'tcPr', 'textDirection', direction(attrs.turn), CELL_END)
  return xml
}
