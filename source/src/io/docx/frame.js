// @ts-check
// קריאת מסגרת הפסקה מ־Word – w:ind end, w:pBdr, w:shd, w:tabs → indentEnd / border / borderColor / shade / tabs (doc/paraframe.js)
import { attr, child } from './parts.js'
import { formatTabs } from '../../doc/paraframe.js'

const LEAD = { dot: 'dot', middleDot: 'dot', hyphen: 'hyphen', underscore: 'line', heavy: 'line', none: 'none' }
const ALIGN = { start: 'start', left: 'start', right: 'end', end: 'end', center: 'center' }
// left/right הם צדדים פיזיים – בפסקה מימין לשמאל left = סוף השורה (כמו w:ind left למעלה)
const ALIGN_RTL = { ...ALIGN, left: 'end', right: 'start' }

export function readFrame(props, bidi, twPerEm = 240) {
  const out = {}
  if (!props) return out
  const ind = child(props, 'ind')
  const end = +(attr(ind, 'end') || attr(ind, bidi ? 'left' : 'right')) || 0
  if (end !== 0 || attr(ind, 'end') != null) out.indentEnd = end / twPerEm
  const b = child(props, 'pBdr')
  if (b) {
    const on = n => {
      const e = child(b, n)
      return e && !['nil', 'none'].includes(attr(e, 'val')) ? e : null
    }
    const t = on('top'),
      bo = on('bottom'),
      l = on('left') || on('start'),
      r = on('right') || on('end')
    out.border = t && bo && (l || r) ? 'box' : t && bo ? 'topbottom' : t ? 'top' : bo ? 'bottom' : null
    const c = attr(t || bo || l || r, 'color')
    if (out.border && c && /^[0-9a-f]{6}$/i.test(c) && c.toUpperCase() !== '444444')
      out.borderColor = '#' + c.toLowerCase()
    if (!out.border) delete out.border
  }
  const fill = attr(child(props, 'shd'), 'fill')
  // לבן הוא רקע הדף: Word כותב אותו גם בפסקאות בלי הצללה (למשל טקסט שהודבק מהרשת)
  if (fill && /^[0-9a-f]{6}$/i.test(fill) && fill.toUpperCase() !== 'FFFFFF') out.shade = '#' + fill.toLowerCase()
  const tabs = child(props, 'tabs')
  if (tabs) {
    const AL = bidi ? ALIGN_RTL : ALIGN
    const list = Array.from(tabs.children)
      .filter(t => t.localName === 'tab' && attr(t, 'val') !== 'clear' && AL[attr(t, 'val')])
      .map(t => ({
        pos: Math.round((+attr(t, 'pos') / 1440) * 25.4 * 10) / 10,
        align: AL[attr(t, 'val')],
        leader: LEAD[attr(t, 'leader')] || 'none'
      }))
      .filter(t => t.pos > 0)
    const s = formatTabs(list)
    if (s) out.tabs = s
  }
  return out
}
