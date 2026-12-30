// @ts-check
// קריאת מסגרת הפסקה מ־Word – w:ind end, w:pBdr, w:shd, w:tabs → indentEnd / border / borderColor / shade / tabs (doc/paraframe.js)
import { attr, child } from './parts.js'
import { readEdges } from '../../doc/paraborders.js'
import { formatTabs } from '../../doc/paraframe.js'

const LEAD = { dot: 'dot', middleDot: 'dot', hyphen: 'hyphen', underscore: 'line', heavy: 'line', none: 'none' }
const ALIGN = {
  start: 'start',
  left: 'start',
  right: 'end',
  end: 'end',
  center: 'center',
  decimal: 'decimal',
  num: 'start'
}
// left/right הם צדדים פיזיים – בפסקה מימין לשמאל left = סוף השורה (כמו w:ind left למעלה)
const ALIGN_RTL = { ...ALIGN, left: 'end', right: 'start' }

/** @param {any} tw @returns {number} מ״מ, בדיוק של עשירית */
export const twipsToMm = tw => Math.round((+tw / 1440) * 25.4 * 10) / 10 || 0

export function readFrame(props, bidi, twPerEm = 240, exact = false) {
  const out = {}
  if (!props) return out
  const ind = child(props, 'ind')
  const end = +(attr(ind, 'end') || attr(ind, bidi ? 'left' : 'right')) || 0
  if (end !== 0 || attr(ind, 'end') != null) out.indentEnd = end / twPerEm
  const b = child(props, 'pBdr')
  if (b) Object.assign(out, readEdges(b, child, attr))
  const fill = attr(child(props, 'shd'), 'fill')
  // לבן הוא רקע הדף: Word כותב אותו גם בפסקאות בלי הצללה (למשל טקסט שהודבק מהרשת)
  if (fill && /^[0-9a-f]{6}$/i.test(fill) && fill.toUpperCase() !== 'FFFFFF') out.shade = '#' + fill.toLowerCase()
  const tabs = child(props, 'tabs')
  if (tabs) {
    const AL = bidi ? ALIGN_RTL : ALIGN
    const list = Array.from(tabs.children)
      .filter(t => t.localName === 'tab' && attr(t, 'val') !== 'clear' && AL[attr(t, 'val')])
      .map(t => ({
        pos: twipsToMm(attr(t, 'pos')),
        align: AL[attr(t, 'val')],
        leader: LEAD[attr(t, 'leader')] || 'none',
        // start ו־end כותב רק רושם (Word כותב left ו־right): תחנת סוף רגילה שלו היא בסוף השורה, ומדויקת מסומנת
        // ברמז (doc/wordhints.js)
        fixed: exact || !['start', 'center', 'end'].includes(attr(t, 'val'))
      }))
      .filter(t => t.pos > 0)
    const s = formatTabs(list)
    if (s) out.tabs = s
  }
  return out
}
