// @ts-check
// מאפייני העיצוב של טבלה ושל תא, ואיך הם עוברים ב־DOM (העתקה והדבקה, ייצוא). איך הם נראים – doc/tableface.js
//   בטבלה: borders – צורת הגבולות (all / outer / inner / horiz / none; null – כל הגבולות, או לפי הסגנון) ·
//     align – המקום בעמוד: null לימין, center, end לשמאל · look – סגנון הטבלה (tablelooks.js) ·
//     dir 'ltr' – העמודה הראשונה משמאל · indent – הזחה מימין במ״מ · pad – שוליים לכל התאים
//   בתא: background · valign · edges – קווים · pad – שוליים · turn – כיוון הטקסט
import { hexColor } from './colors.js'
import { late } from './lateattrs.js'
import { cleanEdges, cleanPad, edgesText, parseEdges, parsePad, TURNS } from './tableedges.js'

export const TABLE_ATTRS = {
  borders: { default: null },
  align: { default: null },
  ...late('table', {
    look: { default: null },
    dir: { default: null },
    indent: { default: null },
    pad: { default: null }
  })
}

const MOST_INDENT = 200
/** הזחה במ״מ, או null @param {any} value */
export const cleanIndent = value => {
  const mm = Math.round(Number(value) * 10) / 10
  return mm > 0 && mm <= MOST_INDENT ? mm : null
}

/** @param {HTMLElement} dom */
export const parseTableLook = ({ dataset }) => ({
  borders: dataset.borders || null,
  align: dataset.align || null,
  look: dataset.look || null,
  dir: dataset.dir === 'ltr' ? 'ltr' : null,
  indent: cleanIndent(dataset.indent),
  pad: parsePad(dataset.pad)
})
export const tableLookDOM = ({ borders, align, look, dir, indent, pad }) => ({
  'data-borders': borders,
  'data-align': align,
  'data-look': look,
  'data-dir': dir,
  'data-indent': indent,
  'data-pad': cleanPad(pad)?.join(' ')
})

const style = name => (value, attrs) => {
  if (value) attrs.style = (attrs.style || '') + `${name}: ${value};`
}
const data =
  (name, text = value => value) =>
  (value, attrs) => {
    if (value) attrs['data-' + name] = text(value)
  }

export const cellAttributes = {
  background: {
    default: null,
    getFromDOM: dom => hexColor(dom.style.backgroundColor) || null,
    setDOMAttr: style('background-color')
  },
  // יישור אנכי בתא: middle / bottom (null – למעלה)
  valign: {
    default: null,
    getFromDOM: dom => (['middle', 'bottom'].includes(dom.style.verticalAlign) ? dom.style.verticalAlign : null),
    setDOMAttr: style('vertical-align')
  },
  ...late(['table_cell', 'table_header'], {
    edges: {
      default: null,
      getFromDOM: dom => parseEdges(dom.dataset.edges),
      setDOMAttr: data('edges', value => edgesText(cleanEdges(value)))
    },
    pad: {
      default: null,
      getFromDOM: dom => parsePad(dom.dataset.pad),
      setDOMAttr: data('pad', value => cleanPad(value)?.join(' '))
    },
    turn: {
      default: null,
      getFromDOM: dom => (TURNS.includes(dom.dataset.turn) ? dom.dataset.turn : null),
      setDOMAttr: data('turn')
    }
  })
}
