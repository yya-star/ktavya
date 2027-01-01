// @ts-check
// אילו חלקים של סגנון טבלה של Word פעילים בטבלה (tblLook). האזורים עצמם – doc/wordface.js
import { LOOK_PARTS } from '../../doc/tablelooks.js'
import { LOOK_FLAGS } from '../export/docxtablelook.js'
import { attr } from './parts.js'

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
