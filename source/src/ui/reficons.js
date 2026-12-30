// הסמלים של לשונית "הפניות": כיתובים, רשימות, תוכן עניינים, ציטוטים והערות. הסימנים מימין לשמאל
const icon = body => `<svg class="ki" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${body}</svg>`
const PICTURE = '<rect x="3.5" y="3" width="17" height="11" rx="1.2"/><path d="M4 12l4.5-4.5 3.5 3.2 2.5-2.2 5.5 4.5"/>'
const ROWS = '<path d="M20.5 7H9M20.5 12H9M20.5 17H9"/><path d="M4 7h1.6M4 12h1.6M4 17h1.6" stroke-width="2"/>'

export const REF_ICONS = {
  caption: icon(PICTURE + '<path d="M13 19H5M17 17.6l1.6-1v5"/>'),
  figures: icon(
    '<rect x="15" y="4" width="5.5" height="4.5" rx=".8"/><rect x="15" y="14.5" width="5.5" height="4.5" rx=".8"/><path d="M12 6.2H7M12 16.8H7M3.5 6.2h1M3.5 16.8h1"/>'
  ),
  update: icon(ROWS + '<path d="M16.5 21.5a4.2 4.2 0 1 0-1-4.2M15.3 14.6v2.9h2.9" stroke-width="1.4"/>'),
  remove: icon(ROWS + '<path d="M15 16.5l5 5M20 16.5l-5 5"/>'),
  level: icon('<path d="M20.5 6H8M17.5 12H8M14.5 18H8M3.5 9v9M1.8 16l1.7 2 1.7-2"/>'),
  cite: icon('<path d="M8.5 4C5 7 5 17 8.5 20M15.5 4c3.5 3 3.5 13 0 16M10.5 10h3M10.5 14h3"/>'),
  sources: icon('<path d="M5 4.5h4v15H5zM9 4.5h4v15H9zM13.6 5.6l3.8-1 3.6 14-3.8 1z"/><path d="M5 8h8"/>'),
  bibliography: icon('<path d="M20 5.5H9M18 9H9M20 14H9M18 17.5H9"/><path d="M4 5.5h1.5M4 14h1.5" stroke-width="2"/>'),
  noteformat: icon('<path d="M20.5 5H11M20.5 9H13M3.5 14h17M20.5 18H9M20.5 21.5H11M5 5.6l1.7-1v5M4 17.6l1.5-.9v4.8"/>'),
  notemark: icon(
    '<path d="M20.5 10H11M20.5 15H4M20.5 20H9"/><path d="M6.5 3v7M3.5 4.7l6 3.6M9.5 4.7l-6 3.6" stroke-width="1.5"/>'
  ),
  convert: icon('<path d="M4 6h11M12 3l3 3-3 3M20 18H9M12 15l-3 3 3 3"/>')
}
