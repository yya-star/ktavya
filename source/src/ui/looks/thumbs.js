// @ts-check
// תמונה קטנה של כל צורת כותרת ושל כל מסגרת לאות פתיחה, באותם כללים שבהם הן מצוירות בחיבור (ornaments/looks.js)
import { headLookCss, capLookCss } from '../../ornaments/looks.js'
import { el } from '../../util.js'

const PT = 0.75

/** @param {string} deco @param {string} text @param {{ size?: number, color?: string }} [look] size – גודל האות בפיקסלים */
export function headThumb(deco, text, { size = 13, color } = {}) {
  const own = headLookCss(deco, size * PT, color),
    head = el('div', { class: 'hd' + (own ? '' : ' deco-' + deco) }, text)
  head.style.cssText = own + ';font-size:' + size + 'px'
  return el('span', { class: 'look-thumb ky-doc', dir: 'rtl', 'aria-hidden': 'true' }, head)
}

/** פסקה קצרה עם אות פתיחה. ‎''‎ – בלי מסגרת @param {string} look @param {{ lines?: number, color?: string }} [opts] */
export function capThumb(look, { lines = 3, color } = {}) {
  const size = 12,
    // ‎::first-letter‎ אינו אלמנט, ולכן הכלל נכתב בגיליון קטן שחל רק על מה שלידו
    css = capLookCss(look, lines, size * PT, color)
  const p = el(
    'p',
    { class: 'dropcap', 'data-dropcap': lines === 3 ? '1' : String(lines), style: { fontSize: size + 'px' } },
    'אשרי האיש אשר לא הלך בעצת רשעים ובדרך חטאים לא עמד ובמושב לצים'
  )
  return el(
    'span',
    { class: 'look-thumb cap ky-doc', dir: 'rtl', 'aria-hidden': 'true' },
    css && el('style', {}, `@scope{p.dropcap.dropcap.dropcap::first-letter{${css}}}`),
    p
  )
}
