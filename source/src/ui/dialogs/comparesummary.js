// @ts-check
// הסיכום של השוואה או שילוב: כמה שינויים סימן כל מתקן, ומה שונה בעיצוב ובהגדרות בלבד ולכן אינו מסומן במסמך
import { attrLabels } from '../../editor/compare/format.js'
import { changesIn } from '../../editor/track/list.js'
import { authorColor } from '../../editor/track/marks.js'
import { downloadText } from '../../io/storage.js'
import { el } from '../../util.js'
import { dialog } from '../dom.js'
import { hint } from './actionForm.js'

const KINDS = {
  text: 'עיצוב של מילים',
  paragraph: 'עיצוב פסקה',
  note: 'עיצוב הערה',
  table: 'טבלה',
  image: 'תמונה',
  list: 'רשימה',
  other: 'עצם אחר'
}
const SAMPLES = 40 // דוגמאות בכל סוג; השאר נמנים

/** הוספות ומחיקות של כל מתקן @param {any} doc */
function byAuthor(doc) {
  /** @type {Map<string, { ins: number, del: number }>} */
  const out = new Map()
  for (const { author, kind } of changesIn(doc)) {
    if (!out.has(author)) out.set(author, { ins: 0, del: 0 })
    out.get(author)[kind]++
  }
  return [...out]
}

/** הבדלי העיצוב לפי סוג ומאפיינים @param {import('../../editor/compare/diff.js').Restyle[]} list */
function byLook(list) {
  /** @type {Map<string, string[]>} */
  const out = new Map()
  for (const { kind, text, attrs } of list) {
    const label = KINDS[kind] + (attrs ? ': ' + attrLabels(attrs) : '')
    if (!out.has(label)) out.set(label, [])
    out.get(label).push(text.length > 90 ? text.slice(0, 90) + '…' : text || '(בלי טקסט)')
  }
  return [...out].sort((a, b) => b[1].length - a[1].length)
}

/** @param {string} title @param {import('../../editor/compare/index.js').Merged} merged */
export function compareSummary(title, { doc, restyled, settings }) {
  const authors = byAuthor(doc),
    looks = byLook(restyled)
  const table = el(
    'table',
    { class: 'tbl cmp-authors' },
    el('tr', {}, ...['שם', 'הוספות', 'מחיקות'].map(head => el('th', {}, head))),
    ...authors.map(([author, { ins, del }]) =>
      el(
        'tr',
        {},
        el('td', { translate: 'no' }, el('span', { class: 'cmp-dot tc-a' + authorColor(author) }), author),
        el('td', {}, ins),
        el('td', {}, del)
      )
    )
  )
  const body = el(
    'div',
    { class: 'cmp-summary' },
    authors.length ? table : el('p', {}, 'לא נמצאו הבדלים בטקסט, ולכן לא נוצר מסמך חדש.'),
    authors.length ? hint('מעבר בין השינויים, קבלה ודחייה – בלשונית סקירה ובחלונית השינויים.') : null,
    el('h3', {}, 'הבדלים בעיצוב בלבד'),
    looks.length ? hint('אינם מסומנים במסמך.') : el('p', { class: 'hint' }, 'לא נמצאו.'),
    ...looks.map(([label, samples]) =>
      el(
        'details',
        {},
        el('summary', {}, label, ' ', el('span', { class: 'cmp-count', translate: 'no' }, samples.length)),
        el('ul', { translate: 'no' }, ...samples.slice(0, SAMPLES).map(text => el('li', {}, text)))
      )
    ),
    settings.length ? el('p', { class: 'cmp-settings' }, el('b', {}, 'הגדרות שונות: '), ...list(settings)) : null
  )
  dialog({
    title: 'סיכום ההשוואה',
    size: 'mid',
    body,
    buttons: [
      { label: 'סגירה', cls: 'pri' },
      {
        label: 'הורדת הסיכום',
        click: () => {
          downloadText('סיכום השוואה.txt', summaryText(title, authors, looks, settings), 'text/plain')
          return false
        }
      }
    ]
  })
}

const list = labels => labels.flatMap((label, i) => (i ? [' · ', el('span', {}, label)] : [el('span', {}, label)]))

function summaryText(title, authors, looks, settings) {
  return [
    title,
    '',
    ...authors.map(([author, { ins, del }]) => `${author}: הוספות ${ins}, מחיקות ${del}`),
    '',
    'הבדלים בעיצוב בלבד:',
    ...looks.flatMap(([label, samples]) => [`${label} (${samples.length})`, ...samples.map(text => '  ' + text)]),
    ...(settings.length ? ['', 'הגדרות שונות: ' + settings.join(', ')] : [])
  ].join('\r\n')
}
