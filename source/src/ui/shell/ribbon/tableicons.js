// האייקונים של פקודות הטבלה: רשת בצבע הטקסט, ומה שהפקודה בוחרת, מוסיפה או משנה – בכחול. ימין ושמאל לפי טבלה עברית.
const BLUE = 'var(--ic-blue, var(--om-ink, currentColor))'
const icon = body =>
  '<svg class="ki" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' +
  body +
  '</svg>'
const frame = '<rect x="3.5" y="4.5" width="17" height="15" rx="1"/>'
const grid = frame + '<path d="M3.5 9.5h17M3.5 14.5h17M9.2 4.5v15M14.8 4.5v15"/>'
const fill = (x, y, w, h) =>
  `<path fill="${BLUE}" fill-opacity=".45" stroke="${BLUE}" d="M${x} ${y}h${w}v${h}h-${w}z"/>`
const blue = d => `<path stroke="${BLUE}" stroke-width="1.8" d="${d}"/>`

export const TABLE_ICONS = {
  select: icon(
    grid + `<path fill="${BLUE}" stroke="${BLUE}" stroke-width="1" d="M12 11v9.5l2.6-2.3 1.8 3.6 1.8-.9-1.8-3.5h3.4z"/>`
  ),
  selectCell: icon(fill(14.8, 4.5, 5.7, 5) + grid),
  selectColumn: icon(fill(14.8, 4.5, 5.7, 15) + grid),
  selectRow: icon(fill(3.5, 4.5, 17, 5) + grid),
  selectTable: icon(fill(3.5, 4.5, 17, 15) + grid),
  rowAbove: icon('<path d="M3.5 11.5h17v9h-17zM3.5 16h17M12 11.5v9"/>' + blue('M12 2.5v6M9 5.5h6')),
  columnRight: icon('<path d="M3.5 3.5h9v17h-9zM8 3.5v17M3.5 12h9"/>' + blue('M18.5 9v6M15.5 12h6')),
  deleteCells: icon(grid + blue('M13.5 13.5l7 7M20.5 13.5l-7 7')),
  splitTable: icon(
    '<path d="M3.5 3.5h17v5h-17zM3.5 15.5h17v5h-17zM12 3.5v5M12 15.5v5"/>' + blue('M3.5 12h2M8 12h2M12.5 12h2M17 12h2')
  ),
  moveUp: icon('<path d="M3.5 4.5h9v15h-9zM3.5 9.5h9M3.5 14.5h9"/>' + blue('M18 19V6M15 9l3-3 3 3')),
  moveDown: icon('<path d="M3.5 4.5h9v15h-9zM3.5 9.5h9M3.5 14.5h9"/>' + blue('M18 5v13M15 15l3 3 3-3')),
  moveRight: icon('<path d="M4 3.5h16v9H4zM9.3 3.5v9M14.7 3.5v9"/>' + blue('M5 18h13M15 15l3 3-3 3')),
  moveLeft: icon('<path d="M4 3.5h16v9H4zM9.3 3.5v9M14.7 3.5v9"/>' + blue('M19 18H6M9 15l-3 3 3 3')),
  fit: icon('<path d="M3.5 4.5v15M20.5 4.5v15"/>' + blue('M7 12h10M9.5 9.5 7 12l2.5 2.5M14.5 9.5 17 12l-2.5 2.5')),
  fitContents: icon(
    '<path d="M7 4.5h10v15H7zM7 12h10"/>' + blue('M2 8.5h3M3.7 7l1.5 1.5L3.7 10M22 8.5h-3M20.3 7l-1.5 1.5 1.5 1.5')
  ),
  fitWindow: icon('<path d="M2.5 4v16M21.5 4v16M5.5 7h13v10h-13zM12 7v10"/>'),
  fitFixed: icon('<path d="M4 9h16v11H4zM12 9v11"/>' + blue('M4 5h16M4 3.5v3M20 3.5v3')),
  evenRows: icon(frame + '<path d="M3.5 9.5h17M3.5 14.5h17"/>' + blue('M12 6v2M12 11v2M12 16v2')),
  height: icon('<path d="M10 4.5h10.5v15H10z"/>' + blue('M5 5v14M3 7l2-2 2 2M3 17l2 2 2-2')),
  width: icon('<path d="M4.5 10h15v10h-15z"/>' + blue('M5 5h14M7 3 5 5l2 2M17 3l2 2-2 2')),
  breakRow: icon('<path d="M4 3.5h16v5H4zM4 15.5h16v5H4z"/>' + blue('M4 12h1.5M8.5 12H10M13 12h1.5M17.5 12H19')),
  headerRow: icon(fill(3.5, 4.5, 17, 5) + frame + '<path d="M3.5 9.5h17M3.5 14.5h17M12 9.5v10"/>'),
  toText: icon(
    '<path d="M12.5 4.5h8v9h-8zM12.5 9h8M16.5 4.5v9"/>' + blue('M3.5 17h17M3.5 20.5h11M8.5 5.5 5 9l3.5 3.5')
  ),
  fromText: icon(
    '<path d="M3.5 10.5h9v9h-9zM3.5 15h9M8 10.5v9"/>' + blue('M20.5 4h-17M20.5 7.5h-8M20.5 11v5M18 14l2.5 2.5')
  ),
  formula: icon(blue('M17 5H7l6 7-6 7h10')),
  properties: icon(
    grid +
      `<circle cx="17.5" cy="17.5" r="4" fill="var(--panel, #fff)" stroke="${BLUE}" stroke-width="1.6"/><path stroke="${BLUE}" stroke-width="1.6" d="M17.5 17v2.2M17.5 15.4v.1"/>`
  ),
  quick: icon(
    grid + `<path fill="${BLUE}" stroke="${BLUE}" stroke-width="1" d="M17 10.5 12.5 17H16l-1.5 5 5.5-7h-3.8z"/>`
  )
}
