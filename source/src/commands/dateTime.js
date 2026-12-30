import { TextSelection } from 'prosemirror-state'
import { hebrewDate } from '../doc/hebrewdate.js'
import { el } from '../util.js'
import { row, sel, stop, hint, box } from '../ui/dialogs/actionForm.js'
import { V, def } from './registry.js'
import { canWrite, stillSelected, commit } from './transaction.js'

function insert(v, state, text) {
  if (
    !stillSelected(v, state) ||
    !(state.selection instanceof TextSelection) ||
    !state.selection.$from.sameParent(state.selection.$to)
  )
    return stop('יש להציב את הסמן בתוך פסקה אחת.')
  return commit(v, state.tr.insertText(text))
}
/** @type {Array<[string, Intl.DateTimeFormatOptions]>} */
const FORMATS = [
  ['he-IL', { dateStyle: 'short' }],
  ['he-IL', { dateStyle: 'long' }],
  ['he-IL', { timeStyle: 'short' }],
  ['he-IL', { dateStyle: 'medium', timeStyle: 'short' }],
  ['en-GB', { dateStyle: 'long' }],
  ['he-IL', { dateStyle: 'full' }]
]
const written = ([locale, opts], now) => new Intl.DateTimeFormat(locale, opts).format(now)

/** התאריך או השעה של עכשיו, בלי חלון */
const insertNow = format => () => {
  const v = V()
  return canWrite(v) && insert(v, v.state, written(format, new Date()))
}

function dateTime() {
  const v = V()
  if (!canWrite(v)) return false
  const state = v.state,
    now = new Date()
  const values = FORMATS.map(format => written(format, now))
  values.splice(2, 0, hebrewDate(now))
  const picker = sel(
    values.map((x, i) => [String(i), x]),
    '1',
    () => {}
  )
  box(
    'תאריך ושעה',
    el(
      'div',
      {},
      el('div', { class: 'frm' }, ...row('תבנית', picker)),
      hint('טקסט קבוע לפי שעון המחשב בעת פתיחת החלון. התאריך העברי מחושב לפי היום האזרחי.')
    ),
    'הוספה',
    () => insert(v, state, values[+picker.value])
  )
}
def('insert_datetime', 'תאריך ושעה…', 'הוספה', dateTime, { icon: '◷' })
def('insert_date', 'התאריך של היום', 'הוספה', insertNow(FORMATS[1]), { key: 'Alt-Shift-d', icon: '◷' })
def('insert_time', 'השעה עכשיו', 'הוספה', insertNow(FORMATS[2]), { key: 'Alt-Shift-t', icon: '◷' })
