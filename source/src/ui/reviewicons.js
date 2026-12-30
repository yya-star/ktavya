// הסמלים של הסקירה, ההגהה, ההגנה והקבצים
const icon = body => `<svg class="ki" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${body}</svg>`
const BUBBLE = '<path d="M20 15a2 2 0 0 1-2 2H9l-5 4V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2z"/>'
const PAGE =
  '<path d="M13 2.5H6A1.5 1.5 0 0 0 4.5 4v16A1.5 1.5 0 0 0 6 21.5h12a1.5 1.5 0 0 0 1.5-1.5V9z"/><path d="M13 2.5V9h6.5"/>'
const HALF = '<path d="M13 2.5H6A1.5 1.5 0 0 0 4.5 4v16A1.5 1.5 0 0 0 6 21.5h5"/><path d="M13 2.5V9h6.5v2"/>'

export const REVIEW_ICONS = {
  prev: icon(BUBBLE + '<path d="M9.5 6.5 13 10l-3.5 3.5"/>'),
  next: icon(BUBBLE + '<path d="M13.5 6.5 10 10l3.5 3.5"/>'),
  done: icon(BUBBLE + '<path d="m8 10 3 3 5-5.5"/>'),
  reply: icon('<path d="M15 8l5 5-5 5"/><path d="M20 13H10a6 6 0 0 1-6-6V5"/>'),
  marks: icon(BUBBLE + '<path d="M8 8h8M8 12h5"/>'),
  spell: icon('<path d="M3 13 7 3l4 10M4.6 9.5h4.8"/><path d="m11 18 3.5 3.5L21 13"/>'),
  aloud: icon('<path d="M4 9.5v5h3.5L12 19V5L7.5 9.5z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6a8 8 0 0 1 0 12"/>'),
  language: icon('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>'),
  info: icon('<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.5v.2"/>'),
  inspect: icon(HALF + '<circle cx="15.5" cy="16" r="3.5"/><path d="m18 18.5 3 3"/>'),
  final: icon(PAGE + '<path d="m8 14.5 2.7 2.7 5-5.4"/>'),
  password: icon(
    '<rect x="5" y="10.5" width="14" height="10" rx="1.5"/><path d="M8 10.5V7a4 4 0 0 1 8 0v3.5M12 14.5v2.5"/>'
  ),
  insertText: icon(HALF + '<path d="M21.5 17H14M17.5 13.5 14 17l3.5 3.5"/>'),
  saveType: icon(HALF + '<path d="M17.5 13v8M14 17.5l3.5 3.5 3.5-3.5"/>'),
  user: icon('<circle cx="12" cy="8" r="4"/><path d="M4 20.5c.8-4 4-6 8-6s7.2 2 8 6"/>'),
  printPick: icon(
    '<path d="M6.5 8V3.5h11V8M6.5 17H4a1 1 0 0 1-1-1V9.5A1.5 1.5 0 0 1 4.5 8h15A1.5 1.5 0 0 1 21 9.5V13"/><path d="M6.5 13h6v7.5h-6zM15 18l2.2 2.2L21 16"/>'
  ),
  pdf: '<span style="font-size:.72em;font-weight:700">PDF</span>',
  rtf: '<span style="font-size:.72em;font-weight:700">RTF</span>'
}
