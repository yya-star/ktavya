// @ts-check
// האייקונים של כלי התמונה והצורות: ציור גאומטרי בקו, ומה שהכלי משנה – בכחול.
import { BLUE, icon } from '../svgicon.js'

const blue = (d, more = '') => `<path stroke="${BLUE}" ${more}d="${d}"/>`
const lines = 'M3 4h18M3 20h18'

const ICONS = {
  rotateRight: icon(
    '<rect x="3.5" y="11" width="11" height="9.5" rx="1"/>' + blue('M9 6.5h6a5 5 0 0 1 5 5V14M17 11.5l3 3 3-3')
  ),
  rotateLeft: icon(
    '<rect x="9.5" y="11" width="11" height="9.5" rx="1"/>' + blue('M15 6.5H9a5 5 0 0 0-5 5V14M1 11.5l3 3 3-3')
  ),
  flipH: icon('<path d="M10 5v14H3z"/>' + blue('M14 5v14h7z') + '<path stroke-dasharray="2 2.5" d="M12 2v20"/>'),
  flipV: icon('<path d="M5 10h14V3z"/>' + blue('M5 14h14v7z') + '<path stroke-dasharray="2 2.5" d="M2 12h20"/>'),
  align_right: icon(`<path d="${lines}"/>` + blue('M12 8h9v8h-9z')),
  align_center: icon(`<path d="${lines}"/>` + blue('M7.5 8h9v8h-9z')),
  align_left: icon(`<path d="${lines}"/>` + blue('M3 8h9v8H3z')),
  inline: icon('<path d="M3 4h18M3 20h18M16 13.5h5M3 13.5h3"/>' + blue('M8.5 7.5h5.5v6H8.5z')),
  wrap_inline: icon('<path d="M3 4h18M3 20h18M16 13.5h5M3 13.5h3"/>' + blue('M8.5 7.5h5.5v6H8.5z')),
  wrap_square: icon('<path d="M3 4h18M3 20h18M3 8h4M17 8h4M3 12h4M17 12h4M3 16h4M17 16h4"/>' + blue('M9 7.5h6v9H9z')),
  wrap_topBottom: icon(`<path d="${lines}"/>` + blue('M8 8h8v8H8z')),
  wrap_behind: icon(blue('M7 6.5h10v11H7z') + `<path d="${lines}M3 9.5h18M3 14.5h18"/>`),
  wrap_front: icon('<path d="M3 4h18M3 20h18M3 9.5h3M18 9.5h3M3 14.5h3M18 14.5h3"/>' + blue('M7 6.5h10v11H7z')),
  ellipse: icon(
    '<rect x="3" y="5" width="18" height="14" stroke-dasharray="2 2.5"/>' +
      blue('M21 12a9 7 0 1 1-18 0 9 7 0 0 1 18 0z')
  ),
  look: icon('<rect x="7" y="7" width="10" height="10"/>' + blue('M3.5 3.5h17v17h-17z')),
  tone: icon('<circle cx="12" cy="12" r="8.5"/>' + blue('M12 3.5a8.5 8.5 0 0 1 0 17z', `fill="${BLUE}" `)),
  size: icon(
    '<rect x="8" y="3.5" width="12.5" height="12.5" rx="1"/>' +
      blue('M3.5 3.5V16M2 5l1.5-1.5L5 5M2 14.5 3.5 16 5 14.5M8 20.5h12.5M9.5 19 8 20.5 9.5 22M19 19l1.5 1.5L19 22')
  ),
  alt: icon(
    '<rect x="3" y="3.5" width="18" height="11" rx="1"/><path d="m6 12 4-4 3 3 2-2 3 3"/>' + blue('M6 18h12M9 21h6')
  ),
  reset: icon('<rect x="8" y="8" width="8" height="8"/>' + blue('M4 9a8.5 8.5 0 1 1-.4 5M3.5 4.5V9H8')),
  replace: icon(
    '<rect x="3" y="3" width="11" height="9" rx="1"/>' +
      blue('M10 15h11v6H10zM17.5 4.5a3.5 3.5 0 0 1 3 3.5v2.5M18.5 8.7l2 2 2-2')
  ),
  compress: icon(
    '<rect x="7.5" y="7.5" width="9" height="9" rx="1"/>' +
      blue(
        'M2.5 2.5l3 3M5.5 3v2.5H3M21.5 2.5l-3 3M18.5 3v2.5H21M2.5 21.5l3-3M5.5 21v-2.5H3M21.5 21.5l-3-3M18.5 21v-2.5H21'
      )
  ),
  save: icon(
    '<rect x="3" y="3" width="18" height="11" rx="1"/><path d="m6 11 4-4 3 3 2-2 3 3"/>' +
      blue('M12 16v6M9.5 19.5 12 22l2.5-2.5')
  ),
  shapes: icon('<rect x="3" y="11.5" width="9" height="9"/>' + blue('M20.5 8a5 5 0 1 1-10 0 5 5 0 0 1 10 0z')),
  textBox: icon('<rect x="3" y="4" width="18" height="16" rx="1"/>' + blue('M17.5 8.5h-9M17.5 12h-11M17.5 15.5H12')),
  wordArt: icon(blue('M5 20.5 12 5l7 15.5M7.5 15h9', 'stroke-width="2.2" ') + '<path d="M3 6.5C7 1.5 17 1.5 21 6.5"/>'),
  chart: icon('<path d="M3 3v17.5h18"/>' + blue('M7 17v-5M11.5 17V7M16 17v-7M20 17v-3', 'stroke-width="2.2" '))
}
/** @param {string} name */
export const pictureIcon = name => ICONS[name]
