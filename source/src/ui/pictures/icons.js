// @ts-check
// האייקונים של כלי התמונה והצורות: ציור גאומטרי בקו, ומה שהכלי משנה – בכחול.
const BLUE = 'var(--ic-blue, var(--om-ink, currentColor))'
const make = body =>
  '<svg class="ki" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' +
  body +
  '</svg>'
const blue = (d, more = '') => `<path stroke="${BLUE}" ${more}d="${d}"/>`
const lines = 'M3 4h18M3 20h18'

const ICONS = {
  rotateRight: make(
    '<rect x="3.5" y="11" width="11" height="9.5" rx="1"/>' + blue('M9 6.5h6a5 5 0 0 1 5 5V14M17 11.5l3 3 3-3')
  ),
  rotateLeft: make(
    '<rect x="9.5" y="11" width="11" height="9.5" rx="1"/>' + blue('M15 6.5H9a5 5 0 0 0-5 5V14M1 11.5l3 3 3-3')
  ),
  flipH: make('<path d="M10 5v14H3z"/>' + blue('M14 5v14h7z') + '<path stroke-dasharray="2 2.5" d="M12 2v20"/>'),
  flipV: make('<path d="M5 10h14V3z"/>' + blue('M5 14h14v7z') + '<path stroke-dasharray="2 2.5" d="M2 12h20"/>'),
  align_right: make(`<path d="${lines}"/>` + blue('M12 8h9v8h-9z')),
  align_center: make(`<path d="${lines}"/>` + blue('M7.5 8h9v8h-9z')),
  align_left: make(`<path d="${lines}"/>` + blue('M3 8h9v8H3z')),
  look: make('<rect x="7" y="7" width="10" height="10"/>' + blue('M3.5 3.5h17v17h-17z')),
  tone: make('<circle cx="12" cy="12" r="8.5"/>' + blue('M12 3.5a8.5 8.5 0 0 1 0 17z', `fill="${BLUE}" `)),
  size: make(
    '<rect x="8" y="3.5" width="12.5" height="12.5" rx="1"/>' +
      blue('M3.5 3.5V16M2 5l1.5-1.5L5 5M2 14.5 3.5 16 5 14.5M8 20.5h12.5M9.5 19 8 20.5 9.5 22M19 19l1.5 1.5L19 22')
  ),
  alt: make(
    '<rect x="3" y="3.5" width="18" height="11" rx="1"/><path d="m6 12 4-4 3 3 2-2 3 3"/>' + blue('M6 18h12M9 21h6')
  ),
  reset: make('<rect x="8" y="8" width="8" height="8"/>' + blue('M4 9a8.5 8.5 0 1 1-.4 5M3.5 4.5V9H8')),
  replace: make(
    '<rect x="3" y="3" width="11" height="9" rx="1"/>' +
      blue('M10 15h11v6H10zM17.5 4.5a3.5 3.5 0 0 1 3 3.5v2.5M18.5 8.7l2 2 2-2')
  ),
  compress: make(
    '<rect x="7.5" y="7.5" width="9" height="9" rx="1"/>' +
      blue(
        'M2.5 2.5l3 3M5.5 3v2.5H3M21.5 2.5l-3 3M18.5 3v2.5H21M2.5 21.5l3-3M5.5 21v-2.5H3M21.5 21.5l-3-3M18.5 21v-2.5H21'
      )
  ),
  save: make(
    '<rect x="3" y="3" width="18" height="11" rx="1"/><path d="m6 11 4-4 3 3 2-2 3 3"/>' +
      blue('M12 16v6M9.5 19.5 12 22l2.5-2.5')
  ),
  shapes: make('<rect x="3" y="11.5" width="9" height="9"/>' + blue('M20.5 8a5 5 0 1 1-10 0 5 5 0 0 1 10 0z')),
  textBox: make('<rect x="3" y="4" width="18" height="16" rx="1"/>' + blue('M17.5 8.5h-9M17.5 12h-11M17.5 15.5H12')),
  wordArt: make(blue('M5 20.5 12 5l7 15.5M7.5 15h9', 'stroke-width="2.2" ') + '<path d="M3 6.5C7 1.5 17 1.5 21 6.5"/>'),
  chart: make('<path d="M3 3v17.5h18"/>' + blue('M7 17v-5M11.5 17V7M16 17v-7M20 17v-3', 'stroke-width="2.2" '))
}
/** @param {string} name */
export const icon = name => ICONS[name]
