// @ts-check
// קריאת העיצוב של טבלת Word: גבולות ורקע (גם מסגנון הטבלה), שוליים, כיוון, הזחה וסגנון של רושם.
// לכל תא נקראים הקווים שהוא מציג בפועל; tablelean.js משאיר בתאים רק מה ששונה מהצורה הכללית של הטבלה.
import { cleanEdges, cleanPad, GRID_LINE, LINE_STYLES, lineOf, same } from '../../doc/tableedges.js'
import { cleanIndent } from '../../doc/tableattrs.js'
import { kindLines, SHAPE_KINDS } from '../../doc/tableface.js'
import { lookText, readLook } from '../../doc/tablelooks.js'
import { inArea, regions } from '../../doc/wordface.js'
import { lookOfStyle } from '../export/docxtablelook.js'
import { attr, child, isOn } from './parts.js'
import { readParts } from './tableparts.js'
import { TWIPS_PER_MM } from '../ooxml.js'
import { fromWordColor } from '../../doc/colors.js'

// ---------- קווים ----------
const STYLES = { dashSmallGap: 'dashed', dotDash: 'dashed', dotDotDash: 'dashed', dashDotStroked: 'dashed' }
/** @param {Element | undefined} node @returns {string | undefined} undefined – לא נקבע */
function readLineNode(node) {
  if (!node) return undefined
  const kind = attr(node, 'val') || 'nil'
  if (kind === 'nil' || kind === 'none') return 'none'
  const style =
    kind in LINE_STYLES ? kind : STYLES[kind] || (/double|triple|thin|thick./i.test(kind) ? 'double' : 'single')
  const width = Math.min(6, Math.max(0.25, (Number(attr(node, 'sz')) || 4) / 8))
  return lineOf(style, width, fromWordColor(attr(node, 'color')) || '#000000')
}
const either = (node, ...names) => names.map(name => child(node, name)).find(n => n)
const sidesOf = node => ({
  top: readLineNode(child(node, 'top')),
  start: readLineNode(either(node, 'start', 'left')),
  bottom: readLineNode(child(node, 'bottom')),
  end: readLineNode(either(node, 'end', 'right')),
  h: readLineNode(child(node, 'insideH')),
  v: readLineNode(child(node, 'insideV')),
  down: readLineNode(child(node, 'tl2br')),
  up: readLineNode(child(node, 'tr2bl'))
})
/** @typedef {ReturnType<typeof sidesOf>} Lines
 * @typedef {{ top: number, bottom: number, left: number, right: number }} Rect */
// קו דק ושחור של כל הטבלה הוא הקו הרגיל של טבלה
const usual = line => (/^single 0\.(25|5) #(000000|888888)$/.test(line || '') ? GRID_LINE : line)

const put = (into, lines) => {
  for (const [side, line] of Object.entries(lines)) if (line) into[side] = line
}

// ---------- סגנון הטבלה ----------
/** @param {Element | undefined} margins */
function readPad(margins) {
  const twips = [['top'], ['start', 'left'], ['bottom'], ['end', 'right']].map(names => {
    const node = either(margins, ...names)
    return node && attr(node, 'type') !== 'nil' ? Number(attr(node, 'w')) || 0 : null
  })
  return margins && twips.some(v => v !== null) ? twips : null
}
/** הסגנון וכל מי שהוא מבוסס עליו, מהכללי למסוים @param {Map<string, Element>} styles @param {string | null} id */
function chain(styles, id) {
  const list = []
  for (
    let at = id && styles.get(id);
    at && !list.includes(at);
    at = styles.get(attr(child(at, 'basedOn'), 'val') || '')
  )
    list.unshift(at)
  return list
}

/** ריווח הפסקאות שקובע סגנון הטבלה. בסגנון הנפוץ של Word אין בטבלה רווח אחרי פסקה, גם כשיש במסמך
 * @param {Element[]} list @returns {Record<string, number> | null} */
function readGaps(list) {
  /** @type {Record<string, number>} */
  const gaps = {}
  for (const style of list) {
    const node = child(child(style, 'pPr'), 'spacing')
    for (const name of ['before', 'after']) {
      const value = Number(attr(node, name) ?? NaN)
      if (value >= 0) gaps[name] = value / 20
    }
    const line = Number(attr(node, 'line'))
    if (line > 0 && (attr(node, 'lineRule') || 'auto') === 'auto') gaps.line = Math.round((line / 240) * 1000) / 1000
  }
  return Object.keys(gaps).length ? gaps : null
}

/** המראה של סגנון שאינו של רושם, לתצוגה (doc/wordface.js)
 * @param {Element[]} list @param {Set<string>} parts @param {(name: string) => number} band @param {boolean} plainRuns
 * @returns {import('../../doc/wordface.js').WordFace | null} */
function readFace(list, parts, band, plainRuns) {
  const { whole, areas } = areasOf(list, plainRuns)
  if (!seen(whole) && !Object.keys(areas).length) return null
  return {
    parts: [...parts],
    rowBand: band('tblStyleRowBandSize'),
    colBand: band('tblStyleColBandSize'),
    whole,
    areas
  }
}
const seen = face => face.fill || face.ink || face.bold || Object.keys(face.borders || {}).length
/** @param {Element[]} list @param {boolean} plainRuns */
function areasOf(list, plainRuns) {
  /** @type {Record<string, any>} */
  const areas = {}
  for (const style of list)
    for (const node of Array.from(style.children).filter(n => n.localName === 'tblStylePr')) {
      const now = (areas[attr(node, 'type') || ''] ||= { borders: {} }),
        { borders, fill, ink, bold } = readArea(node)
      put(now.borders, borders)
      if (fill) now.fill = fill
      if (ink) now.ink = ink
      if (bold != null && !plainRuns) now.bold = bold
    }
  /** @type {any} */
  const whole = {
    fill: list.reduce((fill, s) => readFill(child(s, 'tcPr')) || fill, null),
    ink: list.reduce((ink, s) => fromWordColor(attr(child(child(s, 'rPr'), 'color'), 'val')) || ink, null)
  }
  for (const [type, face] of Object.entries(areas)) if (!seen(face)) delete areas[type]
  return { whole, areas }
}
/** המראה שסגנון טבלה נותן לכל אזור, להשוואה אחרי החלפת הערכה @param {Map<string, Element>} styles @param {string} id */
export const styleColors = (styles, id) => areasOf(chain(styles, id), false)
/** יש בטבלה אותיות שנכתב בהן במפורש "בלי הדגשה". העורך לא מציג את זה, ולכן שם ההדגשה של הסגנון לא מוצגת @param {Element[][]} grid */
const areaRuns = grid =>
  grid.flat().some(cell =>
    Array.from(cell.getElementsByTagNameNS('*', 'r')).some(run => {
      const bold = child(child(run, 'rPr'), 'b')
      return bold && !isOn(bold)
    })
  )

/** @param {Element} table @param {Element[][]} grid התאים בכל שורה @param {number} columns
 * @param {{ styles: Map<string, Element>, plain: boolean }} options plain – רק הקווים של הטבלה כולה והתאים עצמם,
 * בלי אזורים מעוצבים (במסמך תאימות הטקסט נשאר כמו במקור, ורקע בלי צבע האותיות שלו עלול להסתיר אותו)
 * @returns {{ table: any, declared: string | null, native: boolean, cell: (row: number, index: number) => any }} */
export function readTableLook(table, grid, columns, { styles, plain }) {
  const props = child(table, 'tblPr'),
    styleId = attr(child(props, 'tblStyle'), 'val') || null,
    list = chain(styles, styleId),
    parts = readParts(child(props, 'tblLook')),
    ltr = !isOn(child(props, 'bidiVisual')),
    height = grid.length
  // הקווים של כל הטבלה: מהסגנון, ואחריו מה שנכתב בטבלה עצמה
  const whole = /** @type {Lines} */ ({})
  for (const style of list) put(whole, sidesOf(child(child(style, 'tblPr'), 'tblBorders')))
  const direct = child(props, 'tblBorders')
  put(whole, sidesOf(direct))
  for (const side of Object.keys(whole)) whole[side] = usual(whole[side])
  const all = { top: 0, bottom: height, left: 0, right: columns }

  const look = readLook(lookOfStyle(styleId)) && lookText(lookOfStyle(styleId) || '', parts)
  // סגנון שהחלקים שלו מוגדרים במלואם (export/docxtablestyle.js): התא כותב רק מה ששונה ממנו
  const native = !!look && list.some(style => child(style, 'tblStylePr'))
  const band = name => list.reduce((n, s) => Number(attr(child(child(s, 'tblPr'), name), 'val')) || n, 1)
  const areas =
    plain || look
      ? []
      : regions(parts, { width: columns, height }, band('tblStyleRowBandSize'), band('tblStyleColBandSize')).flatMap(
          ([type, areaOf]) =>
            list.flatMap(style =>
              Array.from(style.children)
                .filter(n => n.localName === 'tblStylePr' && attr(n, 'type') === type)
                .map(node => ({ areaOf, ...readArea(node) }))
            )
        )
  const wholeFill = plain ? null : list.reduce((fill, s) => readFill(child(s, 'tcPr')) || fill, null)

  const jc = attr(child(props, 'jc'), 'val'),
    left = jc === 'end' || jc === (ltr ? 'left' : 'right') || (ltr && (!jc || jc === 'start'))
  const pad = [...list.map(s => child(s, 'tblPr')), props].reduce((now, node) => {
    const own = readPad(child(node, 'tblCellMar'))
    return own ? own.map((v, i) => v ?? now?.[i] ?? null) : now
  }, /** @type {(number | null)[] | null} */ (null))
  const places = grid.map((cells, r) => {
    let at = 0
    return cells.map(cell => {
      const wide = Math.max(1, Number(attr(child(child(cell, 'tcPr'), 'gridSpan'), 'val')) || 1)
      const place = { top: r, bottom: r + 1, left: at, right: at + wide }
      at += wide
      return place
    })
  })
  const merge = (r, c) => {
    const node = child(child(grid[r]?.[c], 'tcPr'), 'vMerge')
    return node ? (attr(node, 'val') === 'restart' ? 'first' : 'next') : ''
  }
  return {
    table: {
      align: jc === 'center' ? 'center' : left ? 'end' : null,
      dir: ltr ? 'ltr' : null,
      look: look || null,
      indent: ltr ? null : cleanIndent(Number(attr(child(props, 'tblInd'), 'w')) / TWIPS_PER_MM),
      pad: tablePad(pad),
      gaps: plain ? readGaps(list) : null,
      face: plain && !look ? readFace(list, parts, band, areaRuns(grid)) : null
    },
    declared: direct ? SHAPE_KINDS.find(kind => sameShape(whole, kind)) || null : null,
    native,
    cell(r, i) {
      const place = places[r][i],
        tcPr = child(grid[r][i], 'tcPr'),
        lines = native ? {} : { top: 'none', start: 'none', bottom: 'none', end: 'none' }
      let fill = native && child(tcPr, 'shd') ? 'transparent' : wholeFill,
        ink = null,
        bold = false
      if (!native) put(lines, inArea(whole, all, place))
      for (const { areaOf, borders, ...face } of areas) {
        const area = areaOf(place)
        if (!area) continue
        put(lines, inArea(borders, area, place))
        fill = face.fill || fill
        ink = face.ink || ink
        bold = face.bold ?? bold
      }
      const { h, v, ...own } = sidesOf(child(tcPr, 'tcBorders'))
      put(lines, own)
      // תא שנמשך לגובה: אין קו בין החלקים שלו
      const below = grid[r + 1]?.findIndex((_, c) => places[r + 1][c].left === place.left)
      if (!native && merge(r, i) === 'next') lines.top = 'none'
      if (!native && merge(r, i) && below >= 0 && merge(r + 1, below) === 'next') lines.bottom = 'none'
      return {
        edges: cleanEdges(lines),
        pad: cellPad(readPad(child(tcPr, 'tcMar')), pad),
        turn: { btLr: 'up', tbRl: 'down', tbRlV: 'down' }[attr(child(tcPr, 'textDirection'), 'val') || ''] || null,
        fill,
        ink,
        bold
      }
    }
  }
}
const readFill = tcPr => fromWordColor(attr(child(tcPr, 'shd'), 'fill'))
function readArea(node) {
  const text = child(node, 'rPr'),
    bold = child(text, 'b')
  return {
    borders: sidesOf(child(child(node, 'tcPr'), 'tcBorders')),
    fill: readFill(child(node, 'tcPr')),
    ink: fromWordColor(attr(child(text, 'color'), 'val')),
    bold: bold ? isOn(bold) : undefined
  }
}
const sameShape = (whole, kind) => {
  const grid = { width: 3, height: 3 },
    cell = (row, col) => kindLines(grid, { row, col, rowspan: 1, colspan: 1 }, kind)
  const corner = cell(0, 0),
    middle = cell(1, 1),
    far = cell(2, 2)
  return (
    [corner.top, corner.start, far.bottom, far.end, middle.top, middle.start].join() ===
    [whole.top, whole.start, whole.bottom, whole.end, whole.h, whole.v].map(l => l || 'none').join()
  )
}

// השוליים הרגילים של Word (0.19 ס״מ בצדדים) הם השוליים הרגילים גם ברושם
const USUAL_PAD = [0, 108, 0, 108]
const toMm = pad => cleanPad(pad.map(v => Math.max(0, v) / TWIPS_PER_MM))
const full = (pad, base) => pad.map((v, i) => v ?? base?.[i] ?? USUAL_PAD[i])
const tablePad = pad => (pad && !same(full(pad, null), USUAL_PAD) ? toMm(full(pad, null)) : null)
const cellPad = (pad, base) =>
  pad && !same(full(pad, base), full([null, null, null, null], base)) ? toMm(full(pad, base)) : null
