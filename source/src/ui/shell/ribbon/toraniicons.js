// האייקונים של הכלים התורניים: הציור מראה את התוצאה בדף. הקו בצבע הטקסט, ומה שהכלי מוסיף או משנה – בכחול.
const BLUE = 'var(--ic-blue, var(--om-ink, currentColor))'
const icon = body =>
  '<svg class="ki" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' +
  body +
  '</svg>'
// א' מצוירת, כדי שתיראה אותו דבר בכל מחשב
const alef = (x, y, size, color, width) =>
  `<path stroke="${color}" stroke-width="${width}" d="M${x} ${y}l${size} ${size}M${x + size * 0.92} ${y}c.3 ${size * 0.35}-.2 ${size * 0.5}-${size * 0.3} ${size * 0.62}M${x + size * 0.3} ${y + size * 0.32}c-${size * 0.32} ${size * 0.2}-${size * 0.3} ${size * 0.4}-${size * 0.26} ${size * 0.68}"/>`

export const TORANI_ICONS = {
  // מילה ולידה ציון קטן, והקו שמתחתיו ההערה
  note: icon(
    alef(11, 3.5, 9, 'currentColor', 1.7) +
      `<path stroke="${BLUE}" stroke-width="1.7" d="M5 4.2 6.8 3v6"/><path d="M21 16.5h-8"/><path stroke="${BLUE}" d="M21 20.5H4"/>`
  ),
  // מילה גדולה ומודגשת בתחילת שורות
  lead: icon(alef(11.5, 3.5, 9.5, BLUE, 2.4) + '<path d="M8 5H3M8 11.5H3M21 16.5H3M21 20.5H3"/>'),
  // השורות אחרי הראשונה נכנסות פנימה, והאחרונה במרכז
  lines: icon(`<path d="M21 4H3M17 9H3M17 14H3"/><path stroke="${BLUE}" stroke-width="1.9" d="M16 19.5H8"/>`),
  // דף: טקסט במרכז ופירושים משני צדיו
  shape: icon(
    `<rect x="3.5" y="2.5" width="17" height="19" rx="1"/><path fill="${BLUE}" stroke="none" d="M9 7h6v7H9z"/><path stroke-width="1.2" d="M6 6.5h1M6 9.5h1M6 12.5h1M17 6.5h1M17 9.5h1M17 12.5h1M6 17h12"/>`
  ),
  // אות בתוך מנעול: העיצוב לא משתנה לפי הטקסט שליד
  fixed: icon(
    alef(9.2, 12.8, 5.6, 'currentColor', 1.5) +
      `<path stroke="${BLUE}" stroke-width="1.7" d="M4.5 10h15v11.5h-15zM8 10V7a4 4 0 0 1 8 0v3"/>`
  )
}
