// @ts-check
// המקום של צורה מקובץ Word: בשורה משלה, בראש העמוד או בתחתיתו, או עם טקסט בצד. ברושם אין מיקום חופשי,
// ולכן מיקום במספרים הופך לצד הקרוב.
import { lineAlign } from './drawings.js'
import { attr, child } from './parts.js'
import { gapOf } from './pictureprops.js'

const first = (node, name) => node?.getElementsByTagNameNS('*', name)[0]

// ימין, מרכז או שמאל: לפי מה שכתוב, או לפי אמצע הצורה ביחס לרוחב הטקסט
function sideOf(anchor, textW, sect) {
  const across = first(anchor, 'positionH'),
    written = first(across, 'align')?.textContent || ''
  if (/^(left|right|center)$/.test(written)) return written
  if (written) return written === 'inside' ? 'right' : 'left'
  const from = across?.getAttribute('relativeFrom') || '',
    wide = Number(first(anchor, 'extent')?.getAttribute('cx')) || 0,
    margin = from === 'page' ? (+attr(child(sect, 'pgMar'), 'left') || 0) * 635 : 0,
    middle = ((Number(first(across, 'posOffset')?.textContent) || 0) - margin + wide / 2) / textW
  return middle < 0.4 ? 'left' : middle > 0.6 ? 'right' : 'center'
}

/** @param {Element} drawing @param {number} textW רוחב הטקסט ב־EMU @param {any} sect
 * @param {boolean} own נכתב ברושם
 * @returns {Record<string, any>} align, wrap, anchor, gap */
export function placeOf(drawing, textW, sect, own) {
  const anchor = first(drawing, 'anchor')
  if (!anchor) return lineAlign(drawing)
  const align = sideOf(anchor, textW, sect),
    end = first(first(anchor, 'positionV'), 'align')?.textContent || '',
    wide = (Number(first(anchor, 'extent')?.getAttribute('cx')) || 0) / textW
  if (first(anchor, 'wrapTopAndBottom') && (end === 'top' || end === 'bottom')) return { align, anchor: end }
  const beside = ['wrapSquare', 'wrapTight', 'wrapThrough'].some(name => first(anchor, name))
  // לצד צורה רחבה מאוד לא נשאר מקום לטקסט
  if (!beside || (wide > 0.8 && !own)) return { align }
  return { align: align === 'center' ? 'right' : align, wrap: 'around', ...gapOf(drawing) }
}
