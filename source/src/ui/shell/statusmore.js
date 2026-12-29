// סידור שורת המצב (visualStatus): בשורה רק מה שצריך בזמן הכתיבה, והשאר בתפריט "עוד" –
// שם אפשר גם להחזיר לשורה כל פריט שרוצים לראות תמיד (prefs.statusShow).
import { userPrefs } from '../../ctx/prefs.js'
import { events } from '../../ctx/events.js'

export const statusTidy = () => userPrefs.prefs?.visualStatus !== false

/** @type {Array<[string, string]>} */
export const STATUS_ITEMS = [
  ['notes', 'מספר הביאורים'],
  ['style', 'סגנון הפסקה'],
  ['print', 'מה יודפס'],
  ['noteOpen', 'איפה הביאורים נפתחים']
]
// 'layout' – הכפתור הקודם; בסידור החדש במקומו שני הכפתורים "דפים" ו"רציף"
export const statusShown = key => !statusTidy() || (userPrefs.prefs.statusShow || []).includes(key)

function toggleShown(key) {
  const list = userPrefs.prefs.statusShow || []
  userPrefs.prefs.statusShow = list.includes(key) ? list.filter(k => k !== key) : [...list, key]
  userPrefs.savePrefs()
  events.emit('ribbon')
}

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
    sub: STATUS_ITEMS.map(([key, name]) => ({ label: mark(statusShown(key), name), run: () => toggleShown(key) }))
  })
  return items
}
