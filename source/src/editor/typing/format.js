// @ts-check
// עיצוב אוטומטי בזמן ההקלדה: קו מפריד, שברים, מירכאות אנגליות וקישורים. כאן רק הזיהוי; הביצוע ב־input.js.
import { typingOn } from './prefs.js'

/** @type {Record<string, string>} */
const FRACTIONS = { '1/2': '½', '1/4': '¼', '3/4': '¾' }
const ADDRESS = /(?:^|[\s(\u05be"״])((?:https?:\/\/|www\.)[^\s<>"״]+|[\w.+-]+@[\w-]+(?:\.[\w-]+)+)$/i

/** מה מתחלף אחרי הקלדת typed ‏('' – Enter) @param {string} before @param {string} typed
 * @returns {{ size: number, text: string, withTyped?: boolean } | null} */
export function formatFor(before, typed) {
  if (typed === ' ' && typingOn('dash')) {
    const m = /[^\s-] (-{1,2})$/.exec(before)
    if (m) return { size: m[1].length, text: '–' }
  }
  if ((!typed || /[\s.,:;!?)]/.test(typed)) && typingOn('fractions')) {
    const m = /(?:^|[\s(\u05be])(1\/2|1\/4|3\/4)$/.exec(before)
    if (m) return { size: 3, text: FRACTIONS[m[1]] }
  }
  return typed && typingOn('quotes') ? englishQuote(before, typed) : null
}

// פותחות מתחלפות כשמקלידים אחריהן אות לועזית: רק אז ידוע שהציטוט אינו עברי
function englishQuote(before, typed) {
  if (/[A-Za-z]/.test(typed)) {
    const open = /(^|[\s(\u2013\u2014-])(["'])$/.exec(before)
    if (open) return { size: 1, text: open[2] === '"' ? '“' : '‘' }
    if (/[A-Za-z]'$/.test(before)) return { size: 1, text: '’' }
  }
  if (typed === '"' && /“[^“”]*[^\s“”]$/.test(before)) return { size: 1, text: '”', withTyped: true }
  if (typed === "'" && /‘[^‘’]*[^\s‘’]$/.test(before)) return { size: 1, text: '’', withTyped: true }
  return null
}

/** כתובת אתר או דוא״ל שהסתיימה לפני הסמן @param {string} before
 * @returns {{ back: number, size: number, href: string } | null} back – כמה תווים בין סוף הכתובת לסמן */
export function addressIn(before) {
  if (!typingOn('link')) return null
  const found = ADDRESS.exec(before)?.[1]
  if (!found) return null
  const text = found.replace(/[.,:;!?)\]'׳]+$/, '')
  if (!/\w\.\w/.test(text)) return null
  const href =
    text.includes('@') && !/^(https?:|www\.)/i.test(text)
      ? 'mailto:' + text
      : /^www\./i.test(text)
        ? 'https://' + text
        : text
  return { back: found.length - text.length, size: text.length, href }
}

/** פסקה של שלושה מקפים או סימני שוויון → סוג המפריד @param {string} text */
export const ruleOf = text =>
  typingOn('rule') ? (/^-{3,}$/.test(text) ? 'line' : /^={3,}$/.test(text) ? 'double' : null) : null
