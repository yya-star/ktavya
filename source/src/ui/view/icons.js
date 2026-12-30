// הסמלים של פקודות התצוגה והמבנה. בכל הסמלים שיש בהם כיוון – לפי כתיבה מימין לשמאל
const icon = body => `<svg class="ki" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${body}</svg>`
const LENS = '<circle cx="10.5" cy="10.5" r="7"/><path d="M15.7 15.7l5.3 5.3"/>'
const PAGE = '<rect x="6" y="3" width="12" height="18" rx="1.2"/>'

export const VIEW_ICONS = {
  zoom: icon(LENS + '<path d="M7.5 10.5h6"/><path d="M10.5 7.5v6"/>'),
  full: icon(
    '<rect x="4" y="2.5" width="16" height="19" rx="1.5"/><path d="M8 10l1.6-1.2v6.4M12 12.2v.01M14.6 10l1.6-1.2v6.4" stroke-width="1.6"/>'
  ),
  page: icon(PAGE + '<path d="M9 7.5h6M9 11h6M9 14.5h3.5"/>'),
  pages: icon(
    '<rect x="2.5" y="4.5" width="8.5" height="13" rx="1"/><rect x="13" y="4.5" width="8.5" height="13" rx="1"/>'
  ),
  width: icon(
    '<rect x="4" y="3" width="16" height="18" rx="1.2"/><path d="M7 12h10M9.3 9.5L6.8 12l2.5 2.5M14.7 9.5l2.5 2.5-2.5 2.5"/>'
  ),
  book: icon(
    '<path d="M12 6.500C10 5 7 4.500 3 4.500v14c4 0 7 .5 9 2 2-1.500 5-2 9-2v-14c-4 0-7 .5-9 2z"/><path d="M12 6.500v14"/>'
  ),
  screen: icon(
    '<rect x="2.5" y="4" width="19" height="13" rx="1.5"/><path d="M9 21h6M7 10V8h2M17 10V8h-2M7 11.500v2h2M17 11.500v2h-2" stroke-width="1.5"/>'
  ),
  promote: icon('<path d="M3 6h9M3 12h18M3 18h18"/><path d="M21 6h-5M18.500 3.500L21 6l-2.500 2.500"/>'),
  up: icon('<path d="M3 10h11M3 15h11M3 20h11M3 4.500h7"/><path d="M19 20V5M15.500 8.500L19 5l3.500 3.500"/>'),
  down: icon('<path d="M3 10h11M3 15h11M3 20h11M3 4.500h7"/><path d="M19 5v15M15.500 16.500L19 20l3.500-3.500"/>'),
  section: icon(
    '<rect x="3" y="8.500" width="18" height="12" rx="1.500" fill="currentColor" fill-opacity=".18"/><path d="M7 12.500h10M7 16.500h10"/><path d="M9 4h12" stroke-width="2.400"/>'
  ),
  demote: icon('<path d="M3 6h9M3 12h18M3 18h18"/><path d="M21 6h-5M18.500 3.500L16 6l2.500 2.500"/>')
}
