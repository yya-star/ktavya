// @ts-check
// מסגרת הפסקה ב־Word – w:pBdr, w:shd, w:tabs (doc/paraframe.js). נקרא מ־pPr ב־io/export/docx.js; הקריאה – io/docx/frame.js.
import { edgesXml } from '../../doc/paraborders.js'
import { parseTabs } from '../../doc/paraframe.js'
import { TAB_GAP, tabGap } from '../../doc/tabplan.js'

const hex = c => (/^#[0-9a-f]{6}$/i.test(c || '') ? c.slice(1).toUpperCase() : null)
const LEAD_W = { none: 'none', dot: 'dot', hyphen: 'hyphen', line: 'underscore' }
const mmTw = mm => Math.round((mm / 25.4) * 1440)

/** המרחק בין תחנות ברירת המחדל, כשהוא לא הרגיל של Word (settings.xml) @param {any} meta */
export const tabGapXml = meta => {
  const gap = tabGap(meta)
  return gap && gap !== TAB_GAP ? `<w:defaultTabStop w:val="${mmTw(gap)}"/>` : ''
}

// a = מאפייני הפסקה, st = הסגנון (גבול/הצללה בסגנון חלים כשאין בפסקה)
export function frameXml(a, st) {
  const border = a.border ?? st?.border,
    shade = a.shade ?? st?.shade,
    col = hex(a.borderColor ?? st?.borderColor) || '444444',
    tabs = a.tabs ?? st?.tabs,
    edges = a.edges || (!a.border && !st?.word && st?.edges)
  let x = ''
  if (edges) x += edgesXml(edges)
  else if (border) {
    const side = n => `<w:${n} w:val="single" w:sz="6" w:space="${border === 'box' ? 4 : 1}" w:color="${col}"/>`
    const sides =
      border === 'box' ? ['top', 'left', 'bottom', 'right'] : border === 'topbottom' ? ['top', 'bottom'] : [border]
    x +=
      '<w:pBdr>' +
      ['top', 'left', 'bottom', 'right']
        .filter(n => sides.includes(n))
        .map(side)
        .join('') +
      '</w:pBdr>'
  }
  if (hex(shade)) x += `<w:shd w:val="clear" w:color="auto" w:fill="${hex(shade)}"/>`
  const list = parseTabs(tabs),
    // תחנה של הסגנון שאין בפסקה – ב־Word צריך לבטל אותה במפורש
    cleared = a.tabs && st?.tabs ? parseTabs(st.tabs).filter(t => !list.some(own => mmTw(own.pos) === mmTw(t.pos))) : []
  if (list.length || cleared.length)
    x +=
      '<w:tabs>' +
      cleared.map(t => `<w:tab w:val="clear" w:pos="${mmTw(t.pos)}"/>`).join('') +
      list
        .map(t => `<w:tab w:val="${t.align}" w:leader="${LEAD_W[t.leader] || 'none'}" w:pos="${mmTw(t.pos)}"/>`)
        .join('') +
      '</w:tabs>'
  return x
}
