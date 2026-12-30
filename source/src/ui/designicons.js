// הסמלים של ערכות הסגנון, הצבעים, הגופנים והריווח בלשונית "עיצוב", ושל הפקודות על סגנונות
const icon = body => `<svg class="ki" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${body}</svg>`
const PAGE = '<rect x="4" y="2.5" width="16" height="19" rx="1.5"/>'

export const DESIGN_ICONS = {
  sets: icon(PAGE + '<path d="M9 7h8" stroke-width="2.4"/><path d="M7 11.5h10M7 14.5h10M11 17.5h6"/>'),
  save: icon(
    '<path d="M20 12V4.5A1.5 1.5 0 0 0 18.5 3h-13A1.5 1.5 0 0 0 4 4.5v15A1.5 1.5 0 0 0 5.5 21H11"/><path d="M8 7.5h8" stroke-width="2.4"/><path d="M8 12h8M17.5 14.5v7M14 18h7"/>'
  ),
  reset: icon('<path d="M4 12a8 8 0 1 0 2.5-5.8"/><path d="M4 3.5V8h4.5"/>'),
  colors: icon(
    '<rect x="3.5" y="4" width="17" height="16" rx="1.5"/><path d="M4 9.3h16v5H4z" fill="currentColor" opacity=".35" stroke="none"/><path d="M4 14.5h16V20H4z" fill="currentColor" opacity=".8" stroke="none"/>'
  ),
  fonts: '<span class="design-fonts" aria-hidden="true">אב</span>',
  spacing: icon(
    '<path d="M21 4H11M21 8H11M21 16H11M21 20H11"/><path d="M5.5 4v16M3 6.5L5.5 4 8 6.5M3 17.5L5.5 20 8 17.5"/>'
  ),
  preset: icon(PAGE + '<path d="M8 12.2l3 3 5.5-6.2" stroke-width="2"/>'),
  update: icon('<path d="M20 5h-9M20 10h-6M20 15H9"/><path d="M4 13.5V20h6.5"/><path d="M4.3 19.7L12 11"/>'),
  reveal: icon(
    '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>'
  ),
  organizer: icon(
    '<rect x="13.5" y="4" width="7" height="16" rx="1.2"/><rect x="3.5" y="4" width="7" height="16" rx="1.2"/><path d="M15.5 8h3M15.5 11h3M5.5 8h3M5.5 11h3"/><path d="M14.5 15.5H8M10 13.5l-2 2 2 2"/>'
  ),
  objects: icon(
    '<rect x="3" y="3.5" width="8" height="8" rx="1"/><circle cx="17" cy="7.5" r="4"/><path d="M3.5 15.5h17v5h-17zM3.5 18h17M12 15.5v5"/>'
  )
}
