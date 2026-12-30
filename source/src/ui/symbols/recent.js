// @ts-check
// הסמלים האחרונים, המשותפים לחלון ולתפריט שברצועה. עד שיש אחרונים מוצגים הנפוצים
import { userPrefs } from '../../ctx/prefs.js'
import { saveTyping } from '../../editor/typing/prefs.js'

const MOST = 28
const COMMON = ['־', '״', '׳', '–', '…', '₪', '€', '©', '°', '½', '×', '±', '→', '←', '•', '✓', '❖', '§']

/** @returns {string[]} */
const saved = () => {
  const list = userPrefs.prefs.typing?.recent
  return Array.isArray(list) ? list.filter(ch => typeof ch === 'string' && ch && ch.length <= 12) : []
}
/** @returns {string[]} */
export const recentSymbols = () => [...new Set([...saved(), ...COMMON])].slice(0, MOST)

/** @param {string} ch */
export const rememberSymbol = ch => saveTyping({ recent: [ch, ...saved().filter(x => x !== ch)].slice(0, MOST) })
