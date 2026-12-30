// @ts-check
// האייקונים של עיצוב הטבלה: תא של ארבע משבצות בקו דק, והגבול שהפקודה קובעת מודגש בכחול
const BLUE = 'var(--ic-blue, var(--om-ink, currentColor))'
const icon = body =>
  '<svg class="ki" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' +
  body +
  '</svg>'
const BOX = 'M4 4h16v16H4z'
const CROSS = 'M12 4v16M4 12h16'
const thin = d => `<path stroke-width="1" stroke-dasharray="0.5 2.4" d="${d}"/>`
const bold = d => `<path stroke="${BLUE}" stroke-width="2.2" d="${d}"/>`
const edge = d => icon(thin(BOX + CROSS) + bold(d))
const fill = (x, y, w, h) =>
  `<path fill="${BLUE}" fill-opacity=".45" stroke="${BLUE}" stroke-width="1" d="M${x} ${y}h${w}v${h}h-${w}z"/>`
const table = '<path d="M3.5 4.5h17v15h-17zM3.5 9.5h17M3.5 14.5h17M9.2 4.5v15M14.8 4.5v15"/>'
const part = (...place) => icon(fill(...place) + table)

export const EDGE_ICONS = {
  bottom: edge('M4 20h16'),
  top: edge('M4 4h16'),
  right: edge('M20 4v16'),
  left: edge('M4 4v16'),
  none: icon(thin(BOX + CROSS)),
  all: edge(BOX + CROSS),
  outside: edge(BOX),
  inside: edge(CROSS),
  insideh: edge('M4 12h16'),
  insidev: edge('M12 4v16'),
  down: icon(thin(BOX) + bold('M4 4l16 16')),
  up: icon(thin(BOX) + bold('M4 20L20 4')),
  dialog: icon('<path d="M4 4h16v16H4z"/>' + fill(4, 4, 8, 8) + '<path d="M12 4v16M4 12h16"/>' + bold('M4 20h16')),
  paint: icon('<path d="M4 20h9"/>' + bold('M4 20V9') + '<path d="M9.5 14.5l1-4L18 3l3 3-7.5 7.5zM16 5l3 3"/>'),
  gridlines: icon('<path stroke-dasharray="1.6 2.2" d="M4 4h16v16H4zM12 4v16M4 12h16"/>'),
  styles: icon(fill(3.5, 4.5, 17, 5) + fill(3.5, 14.5, 17, 5) + '<path d="M3.5 4.5h17v15h-17zM12 9.5v10"/>'),
  clear: icon(
    '<path d="M3.5 4.5h17v7M3.5 4.5v15h8M3.5 9.5h17M3.5 14.5h9M9.2 4.5v15"/>' + bold('M15.5 15.5l5 5M20.5 15.5l-5 5')
  ),
  header: part(3.5, 4.5, 17, 5),
  total: part(3.5, 14.5, 17, 5),
  rows: part(3.5, 9.5, 17, 5),
  first: part(14.8, 4.5, 5.7, 15),
  last: part(3.5, 4.5, 5.7, 15),
  cols: part(9.2, 4.5, 5.6, 15),
  margins: icon('<path d="M3.5 3.5h17v17h-17z"/>' + bold('M8 8h8v8H8z')),
  turn: icon('<path d="M4 4h16v16H4z"/>' + bold('M9 7v9M6.5 13.5L9 16l2.5-2.5') + '<path d="M15.5 7v10"/>')
}

// שלוש שורות טקסט במקום שלהן בתוך התא
export function alignIcon(valign, align) {
  const y = { top: 6.5, middle: 9.5, bottom: 12.5 }[valign],
    at = { right: 17.5, center: 12, left: 6.5 }[align]
  const line = (dy, w) => {
    const x = align === 'right' ? at - w : align === 'center' ? at - w / 2 : at
    return `M${x} ${y + dy}h${w}`
  }
  return icon('<path stroke-width="1" d="M3.5 3.5h17v17h-17z"/>' + bold(line(0, 9) + line(2.5, 6) + line(5, 9)))
}
