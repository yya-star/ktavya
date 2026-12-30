// הסמלים של הגדרת העמוד, המעברים, הכותרות ומספר העמוד
const icon = body => `<svg class="ki" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${body}</svg>`
const PAGE = '<rect x="4" y="2.5" width="16" height="19" rx="1.5"/>'
const HALVES =
  '<path d="M5 2.5v5A1.5 1.5 0 0 0 6.5 9h11A1.5 1.5 0 0 0 19 7.5v-5M5 21.5v-5A1.5 1.5 0 0 1 6.5 15h11a1.5 1.5 0 0 1 1.5 1.5v5"/>'
const DASH = '<path d="M2.5 12h19" stroke-dasharray="2.6 2.2"/>'
const ONE = '<path d="M11.2 10.7l1.3-1v5" stroke-width="1.4"/>'
const TWO = '<path d="M10.5 10.7q.2-1.3 1.6-1.3 1.5 0 1.5 1.3 0 .9-3.1 3.9h3.3" stroke-width="1.4"/>'
const HASH = '<path d="M10.8 8.2l-1 7.6M14.4 8.2l-1 7.6M8.4 10.6h7.6M8 13.4h7.6" stroke-width="1.4"/>'
const cross = '<path d="M14.5 15.5l5 5M19.5 15.5l-5 5"/>'
const band = (y, fill) =>
  `<rect x="6.5" y="${y}" width="11" height="3.4" rx=".6"${fill ? ' fill="currentColor" opacity=".45" stroke="none"' : ''}/>`

export const PAGE_ICONS = {
  portrait: icon('<rect x="6" y="3" width="12" height="18" rx="1.5"/>'),
  landscape: icon('<rect x="3" y="6" width="18" height="12" rx="1.5"/>'),
  size: icon(PAGE + '<path d="M8 12h8M8 12l1.8-1.8M8 12l1.8 1.8M16 12l-1.8-1.8M16 12l-1.8 1.8"/>'),
  next: icon(HALVES + DASH),
  cont: icon('<rect x="4" y="2.5" width="16" height="19" rx="1.5"/>' + DASH),
  even: icon(HALVES + TWO),
  odd: icon(HALVES + ONE),
  wrap: icon('<path d="M19 5v6a3 3 0 0 1-3 3H6M9.5 10.5L6 14l3.5 3.5"/>'),
  header: icon(PAGE + band(5, true)),
  footer: icon(PAGE + band(15.6, true)),
  headerOff: icon(
    '<path d="M12 21.5H5.5A1.5 1.5 0 0 1 4 20V4a1.5 1.5 0 0 1 1.5-1.5h13A1.5 1.5 0 0 1 20 4v8"/>' +
      band(5, true) +
      cross
  ),
  number: icon(PAGE + HASH),
  numberTop: icon(PAGE + '<circle cx="12" cy="6.4" r="1.5" fill="currentColor" stroke="none"/>'),
  numberTopOuter: icon(PAGE + '<circle cx="7.6" cy="6.4" r="1.5" fill="currentColor" stroke="none"/>'),
  numberBottom: icon(PAGE + '<circle cx="12" cy="17.6" r="1.5" fill="currentColor" stroke="none"/>'),
  numberBottomOuter: icon(PAGE + '<circle cx="7.6" cy="17.6" r="1.5" fill="currentColor" stroke="none"/>'),
  numberBottomInner: icon(PAGE + '<circle cx="16.4" cy="17.6" r="1.5" fill="currentColor" stroke="none"/>'),
  numberHere: icon('<path d="M3 7h18M3 17h18M3 12h5M16 12h5"/>' + HASH),
  numberOff: icon(
    '<path d="M12 21.5H5.5A1.5 1.5 0 0 1 4 20V4a1.5 1.5 0 0 1 1.5-1.5h13A1.5 1.5 0 0 1 20 4v8"/>' + HASH + cross
  ),
  columns1: icon('<path d="M5 5h14M5 9h14M5 13h14M5 17h9"/>'),
  columns2: icon('<path d="M3.5 5h7M3.5 9h7M3.5 13h7M3.5 17h7M13.5 5h7M13.5 9h7M13.5 13h7M13.5 17h7"/>'),
  columns3: icon(
    '<path d="M3 5h4.6M3 9h4.6M3 13h4.6M3 17h4.6M9.7 5h4.6M9.7 9h4.6M9.7 13h4.6M9.7 17h4.6M16.4 5H21M16.4 9H21M16.4 13H21M16.4 17H21"/>'
  )
}
