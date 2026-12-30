// הסמלים של מעקב אחר שינויים
const icon = body => `<svg class="ki" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${body}</svg>`
const LINES = '<path d="M20.5 5h-17M20.5 10h-9"/>'
const PAGE =
  '<path d="M13 21H6.5A1.5 1.5 0 0 1 5 19.5v-16A1.5 1.5 0 0 1 6.5 2H15l4 4v5"/><path d="M15.5 7H9M15.5 11H9"/>'

export const TRACK_ICONS = {
  track: icon(
    LINES +
      '<path d="M20.5 15h-5" /><path d="M20.5 10h-9" stroke-width="3.6" opacity=".28"/><path d="M4 20.5l.8-3 6.2-6.2 2.2 2.2-6.2 6.2z"/>'
  ),
  accept: icon(PAGE + '<path d="M14.5 18.5l2.3 2.3 4.7-5" stroke-width="2.3"/>'),
  reject: icon(PAGE + '<path d="M15.5 15.5l5.5 5.5M21 15.5L15.5 21" stroke-width="2.3"/>'),
  // בעברית ממשיכים שמאלה
  next: icon('<path d="M20.5 4v16M16 12H4M9 7l-5 5 5 5"/>'),
  prev: icon('<path d="M3.5 4v16M8 12h12M15 7l5 5-5 5"/>'),
  pane: icon(
    '<rect x="3" y="3.5" width="18" height="17" rx="1.5"/><path d="M14 3.5v17M17 8h1.5M17 12h1.5M17 16h1.5M6.5 8h4M6.5 12h4"/>'
  ),
  all: icon(LINES + '<path d="M20.5 15h-17M20.5 18.5h-8M11.5 10h-8" /><path d="M11.5 12.5h9" stroke-width="1.3"/>'),
  final: icon('<path d="M20.5 5h-17M20.5 10h-17M20.5 15h-17M20.5 20h-9"/>'),
  original: icon(
    '<path d="M20.5 5h-17M20.5 10h-17M20.5 15h-9"/><path d="M8.5 14.5A3.5 3.5 0 1 1 5 18M8.5 14.5H5.5M8.5 14.5v3" stroke-width="1.5"/>'
  ),
  print: icon(
    '<path d="M7 8V3h10v5M7 17H4.5A1.5 1.5 0 0 1 3 15.5V9.5A1.5 1.5 0 0 1 4.5 8h15A1.5 1.5 0 0 1 21 9.5v6a1.5 1.5 0 0 1-1.5 1.5H17"/><path d="M7 13.5h10V21H7zM9.5 17.3h5"/>'
  )
}
