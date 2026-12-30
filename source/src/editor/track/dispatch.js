// @ts-check
// החיבור של הרישום לעורכים: האם רושמים במסמך הזה, בשם מי, ומה קורה לכל עסקה לפני שהיא חלה.
import { docState } from '../../ctx/doc.js'
import { userPrefs } from '../../ctx/prefs.js'
import { services } from '../../ctx/services.js'
import { SETTLED, record, settle } from './record.js'
import { display, setDisplay } from './display.js'
import { closeComposition, isComposing } from './compose.js'

/** במסמך Word השינויים שבקובץ נשמרים כמו שהם ולא נערכים כאן, ובעלון אין רישום @param {any} [meta] */
export const canTrack = (meta = docState.meta) => !!meta && !meta.word && !meta.leaflet
export const recording = (meta = docState.meta) => canTrack(meta) && meta.settings?.track === true

/** שם המחבר בשינויים, אותו שם כמו בהערות המגיה */
export const authorName = () => userPrefs.prefs?.authorName || ''
/** @param {string} author */
export const authorLabel = author => author || 'מגיה'

const TOGETHER = 5 * 60e3
let last = { author: '', date: '' }
/** שינויים שנעשו ברצף מקבלים אותו זמן, ולכן נשארים שינוי אחד */
function stampNow() {
  const author = authorName(),
    now = Date.now()
  if (last.author !== author || !(now - Date.parse(last.date) < TOGETHER))
    last = { author, date: new Date(now).toISOString().slice(0, 17) + '00Z' }
  return last
}

let told = 0
function tellMissed() {
  if (Date.now() - told < 4000) return
  told = Date.now()
  setTimeout(() => services.toast('הפעולה הזו אינה נרשמת כשינוי. אפשר לבטל אותה עם Ctrl+Z'), 0)
}

/** @param {any} state @param {any} tr */
function write(state, tr) {
  if (!recording()) return settle(tr)
  const { tr: made, missed } = record(state, tr, stampNow())
  if (missed) tellMissed()
  // בתצוגת המקור מה שנכתב לא נראה
  if (made.docChanged && display() === 'original' && !tr.getMeta(SETTLED)) setTimeout(() => setDisplay('all'), 0)
  return made
}

/** עסקה במסמך כולו שמעבירה אליו עריכה של ביאור, שכבר נרשמה בעורך שלו @param {any} view @param {any} inner */
export const noteEdit = (view, inner) =>
  view.state.tr.setMeta(SETTLED, true).setMeta('composition', inner.getMeta('composition'))

/** @param {any} state @param {any} tr @returns {any} העסקה שתחול */
export function tracked(state, tr) {
  if (!canTrack()) return tr
  try {
    const closed = closeComposition(tr, write)
    if (closed) return closed
    return !tr.docChanged || isComposing(state, tr) ? tr : write(state, tr)
  } catch (e) {
    services.logError(e, 'dispatch')
    return tr
  }
}
