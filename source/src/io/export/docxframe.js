// @ts-check
// מסגרת הפסקה ב־Word – w:pBdr, w:shd, w:tabs (doc/paraframe.js). נקרא מ־pPr ב־io/export/docx.js; הקריאה – io/docx/frame.js.
import { edgesXml } from '../../doc/paraborders.js'
import { parseTabs } from '../../doc/paraframe.js'
import { TAB_GAP, tabGap } from '../../doc/tabplan.js'
import { twips } from '../ooxml.js'
import { toWordColor } from '../../doc/colors.js'

const LEAD_W = { none: 'none', dot: 'dot', hyphen: 'hyphen', line: 'underscore' }

/** המרחק בין תחנות ברירת המחדל, כשהוא לא הרגיל של Word (settings.xml) @param {any} meta */
export const tabGapXml = meta => {
  const gap = tabGap(meta)
  return gap && gap !== TAB_GAP ? `<w:defaultTabStop w:val="${twips(gap)}"/>` : ''
}

// a = מאפייני הפסקה, st = הסגנון (גבול/הצללה בסגנון חלים כשאין בפסקה)
export function frameXml(a, st) {
  const border = a.border ?? st?.border,
    shade = a.shade ?? st?.shade,
    col = toWordColor(a.borderColor ?? st?.borderColor) || '444444',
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
  if (toWordColor(shade)) x += `<w:shd w:val="clear" w:color="auto" w:fill="${toWordColor(shade)}"/>`
  const list = parseTabs(tabs),
    // תחנה של הסגנון שאין בפסקה – ב־Word צריך לבטל אותה במפורש
    cleared =
      a.tabs && st?.tabs ? parseTabs(st.tabs).filter(t => !list.some(own => twips(own.pos) === twips(t.pos))) : []
  if (list.length || cleared.length)
    x +=
      '<w:tabs>' +
      cleared.map(t => `<w:tab w:val="clear" w:pos="${twips(t.pos)}"/>`).join('') +
      list
        .map(t => `<w:tab w:val="${t.align}" w:leader="${LEAD_W[t.leader] || 'none'}" w:pos="${twips(t.pos)}"/>`)
        .join('') +
      '</w:tabs>'
  return x
}
