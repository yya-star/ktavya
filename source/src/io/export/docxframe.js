// @ts-check
// מסגרת הפסקה ב־Word – w:pBdr, w:shd, w:tabs (doc/paraframe.js). נקרא מ־pPr ב־io/export/docx.js; הקריאה – io/docx/frame.js.
import { parseTabs } from '../../doc/paraframe.js'

const hex = c => (/^#[0-9a-f]{6}$/i.test(c || '') ? c.slice(1).toUpperCase() : null)
const LEAD_W = { none: 'none', dot: 'dot', hyphen: 'hyphen', line: 'underscore' }
const mmTw = mm => Math.round((mm / 25.4) * 1440)

// a = מאפייני הפסקה, st = הסגנון (גבול/הצללה בסגנון חלים כשאין בפסקה)
export function frameXml(a, st) {
  const border = a.border ?? st?.border,
    shade = a.shade ?? st?.shade,
    col = hex(a.borderColor ?? st?.borderColor) || '444444',
    tabs = a.tabs ?? st?.tabs
  let x = ''
  if (border) {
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
  const list = parseTabs(tabs)
  if (list.length)
    x +=
      '<w:tabs>' +
      list
        .map(t => `<w:tab w:val="${t.align}" w:leader="${LEAD_W[t.leader] || 'none'}" w:pos="${mmTw(t.pos)}"/>`)
        .join('') +
      '</w:tabs>'
  return x
}
