// שורות שמסתיימות באמצע קטע: קטע שממשיך בעמוד הבא מיושר לשני הצדדים גם בשורה האחרונה שלו (text-align-last), אבל
// הדפדפן מחיל את זה גם על כל שורה שלפני מעבר שורה ידני. המדידה כאן בעמוד הגמור, ולא משנה את חלוקת השורות
import { elem, px } from './stream.js'

const SAME_LINE = 0.55 // מגובה השורה, כמו ב־countLines
const LEAST = 1 // פיקסלים שלא שווה להשלים
const MARK = { width: '1px', height: '0.7em' } // בלי גובה הסימן לא נמדד
const SHORT = 0.75 // שורה קצרה מזה לא נמתחת לכל הרוחב

// הרוחב של השורה האחרונה בטווח
function lastWidth(range, lineH) {
  const rects = [...range.getClientRects()].filter(r => r.width > 0 && r.height > 0)
  if (!rects.length) return 0
  const mid = r => (r.top + r.bottom) / 2,
    at = mid(rects.at(-1)),
    row = rects.filter(r => Math.abs(mid(r) - at) < lineH * SAME_LINE)
  return Math.max(...row.map(r => r.right)) - Math.min(...row.map(r => r.left))
}
const lineOf = el => parseFloat(getComputedStyle(el).lineHeight) || 16
const upTo = (el, end) => {
  const r = document.createRange()
  r.selectNodeContents(el)
  if (end) r.setEndBefore(end)
  return r
}

/** השורות שלפני מעברי שורה בקטעים שנחתכו לא נמתחות: הרווח שנשאר בהן תפוס, וליישור לא נשאר מה לחלק
 * @param {HTMLElement} root */
export function relaxBreaks(root) {
  const jobs = []
  for (const el of root.querySelectorAll('[style*="text-align-last: justify"]')) {
    const brs = [...el.querySelectorAll('br')]
    if (!brs.length) continue
    const lineH = lineOf(el),
      list = brs.map(br => ({ br, full: lastWidth(upTo(el, br), lineH), pad: elem('span', 'line-pad') }))
    jobs.push({ el, list, lineH })
  }
  for (const { el, list } of jobs) {
    el.style.textAlignLast = 'auto'
    // הסימן נכנס כבר לפני המדידה: רווח שלפני מעבר השורה תופס מקום רק כשיש אחריו משהו
    for (const { br, pad } of list) {
      Object.assign(pad.style, MARK)
      br.before(pad)
    }
  }
  for (const { el, list, lineH } of jobs) for (const j of list) j.free = j.full - lastWidth(upTo(el, j.br), lineH)
  for (const { el, list } of jobs) {
    el.style.textAlignLast = 'justify'
    for (const { pad, free } of list)
      if (free < LEAST) pad.remove()
      else Object.assign(pad.style, { width: px(free + 0.5), height: '' })
  }
}

/** רוחב השורה האחרונה של הקטע, כחלק מהשורה המלאה @param {HTMLElement} el פסקה שמיושרת לשני הצדדים גם בסופה */
export function lastLinePart(el) {
  // שורה של מילה אחת לא נמתחת, ולכן נוסף אחריה סימן זמני שדוחף אותה לקצה
  const mark = elem('span', 'line-pad')
  Object.assign(mark.style, MARK)
  el.append(' ', mark)
  const range = upTo(el, null),
    lineH = lineOf(el),
    was = el.style.textAlignLast
  el.style.textAlignLast = 'justify'
  const full = lastWidth(range, lineH)
  el.style.textAlignLast = 'auto'
  const own = lastWidth(range, lineH)
  el.style.textAlignLast = was
  mark.previousSibling.remove()
  mark.remove()
  return full ? own / full : 1
}

/** קטע שנחתך באמצע שורה: שורה קצרה נשארת קצרה @param {HTMLElement | null | undefined} el */
export function endShort(el) {
  if (el?.style.textAlignLast === 'justify' && lastLinePart(el) < SHORT) el.style.textAlignLast = 'start'
}
