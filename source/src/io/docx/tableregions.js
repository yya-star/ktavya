// @ts-check
// האזורים שסגנון טבלה של Word מעצב לחוד – שורת כותרת, שורת סיכום, פסים ועמודות קצה – ומה מהם פעיל בטבלה (tblLook)
import { LOOK_PARTS } from '../../doc/tablelooks.js'
import { LOOK_FLAGS } from '../export/docxtablelook.js'
import { attr } from './parts.js'

/** @typedef {{ top: number, bottom: number, left: number, right: number }} Rect */

/** החלקים שסגנון הטבלה מדגיש @param {Element | undefined} node tblLook */
export function readParts(node) {
  const bits = parseInt(attr(node, 'val') || '', 16) || 0
  return new Set(
    LOOK_PARTS.filter(part => {
      const [name, bit, off] = LOOK_FLAGS[part],
        flag = attr(node, name)
      return (flag ? !['0', 'false', 'off'].includes(flag) : !!(bits & bit)) !== !!off
    })
  )
}

// האזורים שסגנון Word מעצב לחוד, מהכללי למסוים; כל אחד מחזיר את האזור שהתא שייך אליו, או null
/** @param {Set<string>} parts @param {{ width: number, height: number }} size @param {number} rowBand @param {number} colBand
 * @returns {[string, (cell: Rect) => Rect | null][]} */
export function regions(parts, { width, height }, rowBand, colBand) {
  const top = parts.has('header') ? 1 : 0,
    bottom = parts.has('total') ? height - 1 : height,
    left = parts.has('first') ? 1 : 0,
    right = parts.has('last') ? width - 1 : width
  const all = { top: 0, bottom: height, left: 0, right: width }
  const strip = (from, size, from0, to0, which) => {
    const index = Math.floor((from - from0) / size),
      start = from0 + index * size
    return from >= from0 && from < to0 && index % 2 === which ? [start, Math.min(to0, start + size)] : null
  }
  const rows = which => c => {
    const at = parts.has('rows') && strip(c.top, rowBand, top, bottom, which)
    return at ? { ...all, top: at[0], bottom: at[1] } : null
  }
  const cols = which => c => {
    const at = parts.has('cols') && strip(c.left, colBand, left, right, which)
    return at ? { ...all, left: at[0], right: at[1] } : null
  }
  const row = (part, from) => c => (parts.has(part) && c.top === from ? { ...all, top: from, bottom: from + 1 } : null)
  const column = (part, test, area) => c => (parts.has(part) && test(c) ? { ...all, ...area } : null)
  return [
    ['band1Vert', cols(0)],
    ['band2Vert', cols(1)],
    ['band1Horz', rows(0)],
    ['band2Horz', rows(1)],
    ['firstCol', column('first', c => c.left === 0, { right: 1 })],
    ['lastCol', column('last', c => c.right === width, { left: width - 1 })],
    ['firstRow', row('header', 0)],
    ['lastRow', row('total', height - 1)]
  ]
}
