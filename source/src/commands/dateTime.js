// תאריך ושעה: טקסט קבוע, או שדה שמתעדכן לבד (doc/docfields.js)
import { docState } from '../ctx/doc.js'
import { dateField, docFieldNode, HEBREW_DATE, LONG_DATE, showsDate } from '../doc/docfields.js'
import { chk } from '../ui/dialogs/controls.js'
import { hebrewDate } from '../doc/hebrewdate.js'
import { el } from '../util.js'
import { row, sel, stop, hint, box } from '../ui/dialogs/actionForm.js'
import { insertInline } from './docfields.js'
import { V, def } from './registry.js'
import { canWrite, stillSelected, commit } from './transaction.js'

/** @param {any} v @param {any} state @param {string | import('prosemirror-model').Node} what טקסט או שדה */
function insert(v, state, what) {
  if (
    !stillSelected(v, state) ||
    !state.selection.$from.parent.inlineContent ||
    !state.selection.$from.sameParent(state.selection.$to)
  )
    return stop('יש להציב את הסמן בתוך פסקה אחת.')
  return typeof what === 'string' ? commit(v, state.tr.insertText(what)) : insertInline(v, what)
}
/** הצורה, והתבנית המקבילה בשדה שמתעדכן @type {Array<[string, Intl.DateTimeFormatOptions, string]>} */
const FORMATS = [
  ['he-IL', { dateStyle: 'short' }, 'd.M.yyyy'],
  ['he-IL', { dateStyle: 'long' }, LONG_DATE],
  ['he-IL', { timeStyle: 'short' }, 'H:mm'],
  ['he-IL', { dateStyle: 'medium', timeStyle: 'short' }, 'd בMMM yyyy, H:mm'],
  ['en-GB', { dateStyle: 'long' }, 'd MMMM yyyy'],
  ['he-IL', { dateStyle: 'full' }, 'dddd, d בMMMM yyyy']
]
/** @param {[string, Intl.DateTimeFormatOptions, string]} format @param {Date} now */
const written = ([locale, opts], now) => new Intl.DateTimeFormat(locale, opts).format(now)

/** התאריך או השעה של עכשיו, בלי חלון */
const insertNow = format => () => {
  const v = V()
  return canWrite(v) && insert(v, v.state, written(format, new Date()))
}

export function dateTime() {
  const v = V()
  if (!canWrite(v)) return false
  const state = v.state,
    now = new Date()
  const values = FORMATS.map(format => written(format, now))
  const fields = FORMATS.map(([locale, , picture]) => dateField(picture, locale === 'en-GB'))
  values.splice(2, 0, hebrewDate(now))
  fields.splice(2, 0, HEBREW_DATE)
  // לחיצה כפולה על שדה תאריך: הצורה שלו מסומנת
  const picked = state.selection.node?.attrs.to,
    form = fields.indexOf(picked)
  let live = showsDate(picked)
  const picker = sel(
    values.map((x, i) => [String(i), x]),
    String(form < 0 ? 1 : form),
    () => {}
  )
  box(
    'תאריך ושעה',
    el(
      'div',
      {},
      el('div', { class: 'frm' }, ...row('תבנית', picker)),
      // בקובץ Word פתוח נכתב טקסט רגיל
      docState.meta.word
        ? ''
        : el(
            'label',
            { class: 'chk-line' },
            chk(live, on => (live = on)),
            'עדכון אוטומטי'
          ),
      hint(
        'לפי שעון המחשב. עם ״עדכון אוטומטי״ מוצג תמיד התאריך של היום שבו פותחים או מדפיסים. התאריך העברי מחושב לפי היום האזרחי.'
      )
    ),
    'הוספה',
    () => insert(v, state, live ? docFieldNode(fields[+picker.value]) : values[+picker.value])
  )
}
def('insert_datetime', 'תאריך ושעה…', 'הוספה', dateTime, { icon: '◷' })
def('insert_date', 'התאריך של היום', 'הוספה', insertNow(FORMATS[1]), { key: 'Alt-Shift-d', icon: '◷' })
def('insert_time', 'השעה עכשיו', 'הוספה', insertNow(FORMATS[2]), { key: 'Alt-Shift-t', icon: '◷' })
