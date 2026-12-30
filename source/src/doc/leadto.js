// @ts-check
// דיבור המתחיל עד תו לבחירה. נשמרים התווים עצמם; '.' לבדו הוא הערך של חיבורים קיימים, ופירושו נקודה או נקודתיים
const USUAL = '.',
  DASH = /[-–—]/
export const MOST = 160 // מעבר לזה כבר אין כאן דיבור המתחיל

/** מה שמוצג בשדה @param {string | null | undefined} stored */
export const shownChars = stored => (!stored || stored === USUAL ? '.:' : stored.trim())
/** מה שנשמר ממה שהוקלד @param {string} typed */
export function storedChars(typed) {
  const chars = [...new Set([...String(typed).replace(/\s/g, '')])].slice(0, 10).join('')
  if (!chars || chars === '.:' || chars === ':.') return USUAL
  // נקודה בלבד, בלי נקודתיים: הרווח מבדיל מהערך של חיבורים קיימים
  return chars === USUAL ? '. ' : chars
}
/** איפה נגמר הדיבור, או ‎-1. התו עצמו נכלל בו, חוץ ממקף: הוא מפריד רק כשהוא עומד בין רווחים, ולא נכלל
 * @param {string} text @param {string} until */
export function leadStop(text, until) {
  const chars = [...shownChars(until)],
    dash = chars.some(c => DASH.test(c))
  for (let i = 1; i < text.length && i < MOST; i++) {
    if (dash && DASH.test(text[i]) && /\s/.test(text[i - 1]) && /\s/.test(text[i + 1] || '')) {
      const end = text.slice(0, i).trimEnd().length
      if (end) return end
    } else if (!DASH.test(text[i]) && chars.includes(text[i])) return i + 1
  }
  return -1
}
