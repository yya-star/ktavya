// סידור שורת המצב (visualStatus): בשורה רק מה שצריך בזמן הכתיבה, והשאר בתפריט "עוד" –
// שם אפשר גם להחזיר לשורה כל פריט שרוצים לראות תמיד (prefs.statusShow).
import { userPrefs } from '../../ctx/prefs.js'
import { events } from '../../ctx/events.js'

export const statusTidy = () => userPrefs.prefs?.visualStatus !== false

// פריטים שמוצגים תמיד, אלא אם הוסתרו (prefs.statusHide)
/** @type {Array<[string, string]>} */
const SHOWN = [
  ['page', 'העמוד הנוכחי'],
  ['words', 'מספר המילים'],
  ['lang', 'שפת הטקסט'],
  ['slider', 'מחוון הזום']
]
// פריטים שמוצגים רק כשנבחרו (prefs.statusShow)
/** @type {Array<[string, string]>} */
const EXTRA = [
  ['printed', 'המספר שמודפס על העמוד'],
  ['place', 'פסקה, שורה ועמודה'],
  ['notes', 'מספר הביאורים'],
  ['style', 'סגנון הפסקה'],
  ['print', 'מה יודפס'],
  ['noteOpen', 'איפה הביאורים נפתחים'],
  ['track', 'מעקב אחר שינויים']
]
// 'layout' – הכפתור הקודם; בסידור החדש במקומו שני הכפתורים "דפים" ו"רציף"
export const statusShown = key => {
  const { statusShow = [], statusHide = [] } = userPrefs.prefs
  if (SHOWN.some(([k]) => k === key))
    return !statusHide.includes(key) && (statusTidy() || !['lang', 'slider'].includes(key))
  return statusShow.includes(key) || (!statusTidy() && !['printed', 'place'].includes(key))
}

function toggleShown(key) {
  const list = SHOWN.some(([k]) => k === key) ? 'statusHide' : 'statusShow',
    now = userPrefs.prefs[list] || []
  userPrefs.prefs[list] = now.includes(key) ? now.filter(k => k !== key) : [...now, key]
  userPrefs.savePrefs()
  events.emit('ribbon')
}
/** מה מוצג בשורה: פריט לכל אפשרות, מסומן כשהיא מוצגת */
export const shownItems = () =>
  [...SHOWN, ...EXTRA].map(([key, name]) => ({ label: mark(statusShown(key), name), run: () => toggleShown(key) }))

const FORMS = { words: ['מילה אחת', 'מילים'], notes: ['ביאור אחד', 'ביאורים'], pages: ['עמוד אחד', 'עמודים'] }
/** "עמוד אחד", "12 עמודים" @param {'words'|'notes'|'pages'} kind @param {number} n */
export const countText = (kind, n) =>
  statusTidy() && n === 1 ? FORMS[kind][0] : n.toLocaleString('he-IL') + ' ' + FORMS[kind][1]

const mark = (on, label) => (on ? '✓ ' : '') + label

/** פריטי התפריט "עוד": קודם מידע, אחריו צורת הכתיבה, תצוגות נוספות, ההדפסה ומה מוצג בשורה.
 * @param {{ info: string[], layout: null | { pages: boolean, set: (mode: string) => void },
 *   noteOpen: null | { now: string, names: Record<string, string>, set: (k: string) => void },
 *   views: any[], print: null | { label: string, run: () => void } }} state */
export function moreItems({ info, layout, noteOpen, views, print }) {
  const items = [{ label: info.filter(Boolean).join(' · '), cls: 'mhead' }, '-']
  if (layout)
    items.push(
      { label: mark(layout.pages, 'כתיבה בדפים'), run: () => layout.set('pages') },
      { label: mark(!layout.pages, 'כתיבה ברצף'), run: () => layout.set('flow') }
    )
  if (noteOpen)
    items.push({
      label: 'איפה הביאורים נפתחים' + (layout?.pages ? ' (בכתיבה ברצף)' : ''),
      sub: Object.entries(noteOpen.names).map(([k, name]) => ({
        label: mark(k === noteOpen.now, name),
        run: () => noteOpen.set(k)
      }))
    })
  if (layout || noteOpen) items.push('-')
  items.push(...views, '-')
  if (print) items.push({ label: print.label + '…', title: 'תצוגה מקדימה להדפסה', run: print.run })
  items.push({
    label: 'מה מוצג בשורה',
    sub: shownItems()
  })
  return items
}
