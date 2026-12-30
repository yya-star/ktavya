// @ts-check
// חלון "מאפייני טבלה": לשוניות לטבלה, לשורה, לעמודה ולתא. ערך ריק – לשורות או לעמודות שנבחרו יש ערכים שונים
import { el } from '../../util.js'
import { box, hint, row, sel } from './actionForm.js'
import { chk } from './controls.js'
import { innerTabs } from './innertabs.js'

const cm = (value, max, min) =>
  /** @type {HTMLInputElement} */ (
    el('input', { type: 'number', dir: 'ltr', min, max, step: 'any', value: value ?? '', placeholder: 'אוטומטי' })
  )
const named = (word, many, [from, to, all]) =>
  to > from ? `${many} ${from}–${to} מתוך ${all}` : `${word} ${from} מתוך ${all}`

const SIDE_NAMES = ['למעלה', 'מימין', 'למטה', 'משמאל']
const USUAL = [0.1, 0.2, 0.1, 0.2] // השוליים הרגילים, בס״מ
/** ארבעת השוליים בס״מ, ותיבה שמחזירה לשוליים הרגילים @param {number[] | null} pad במ״מ, לפי כיוון הטבלה
 * @param {string} usual @param {boolean} ltr */
function padFields(pad, usual, ltr) {
  const place = i => (ltr && i % 2 ? 4 - i : i)
  const fields = SIDE_NAMES.map((name, i) => {
    const field = cm(pad ? pad[place(i)] / 10 : USUAL[i], 5, 0)
    field.setAttribute('aria-label', name)
    return field
  })
  const show = on => fields.forEach(field => (field.disabled = !on))
  let own = !!pad
  show(own)
  const toggle = chk(
    !own,
    on => {
      own = !on
      show(own)
    },
    usual
  )
  return {
    fields,
    rows: [
      el('div', { class: 'checks-line' }, toggle),
      ...row(
        'שוליים בס״מ',
        el('div', { class: 'pad-fields' }, ...fields.map((field, i) => el('label', {}, SIDE_NAMES[i], field)))
      )
    ],
    value: () => (own ? fields.map((_, i) => (fields[place(i)].valueAsNumber || 0) * 10) : null)
  }
}

/** @param {any} was הערכים הנוכחיים (commands/tableprops.js) @param {(now: any) => boolean} apply
 * @param {number} [tab] הלשונית שנפתחת */
export function tablePropsDialog(was, apply, tab = 0) {
  const now = { ...was }
  const set = key => value => (now[key] = value)
  const ltr = was.dir === 'ltr',
    total = cm(was.total, 100, 1),
    height = cm(was.height, 25, 0),
    column = cm(was.column, 50, 0.5),
    indent = cm(was.indent, 20, 0),
    tablePad = padFields(was.tablePad, 'השוליים הרגילים', ltr),
    pad = padFields(was.pad, 'כמו בכל הטבלה', ltr)
  column.placeholder = 'ערכים שונים'
  const showFields = () => {
    total.disabled = now.fit !== 'fixed'
    indent.disabled = now.align !== 'start'
  }
  showFields()
  const table = [
    ...row(
      'רוחב הטבלה',
      sel(
        [
          ['window', 'כל רוחב הדף'],
          ['contents', 'לפי התוכן'],
          ['fixed', 'רוחב קבוע']
        ],
        was.fit,
        value => {
          now.fit = value
          showFields()
        }
      )
    ),
    ...row('רוחב קבוע בס״מ', total),
    ...row(
      'יישור בעמוד',
      sel(
        [
          ['start', 'לימין'],
          ['center', 'למרכז'],
          ['end', 'לשמאל']
        ],
        was.align,
        value => {
          now.align = value
          showFields()
        }
      )
    ),
    ...row('הזחה מימין בס״מ', indent),
    ...row(
      'כיוון הטבלה',
      sel(
        [
          ['rtl', 'מימין לשמאל'],
          ['ltr', 'משמאל לימין']
        ],
        was.dir,
        set('dir')
      )
    ),
    el('h3', { class: 'tc-title' }, 'שוליים בכל התאים'),
    ...tablePad.rows
  ]
  const line = [
    hint(named('שורה', 'שורות', was.rows)),
    ...row('גובה בס״מ', height),
    ...row(
      'סוג הגובה',
      sel(
        [
          ['least', 'לפחות'],
          ['exact', 'בדיוק']
        ],
        was.rule,
        set('rule')
      )
    ),
    el(
      'div',
      { class: 'checks-line' },
      chk(was.split, set('split'), 'השורה יכולה להימשך לעמוד הבא'),
      chk(was.header, set('header'), 'חזרה כשורת כותרת בראש כל עמוד')
    ),
    hint('בגובה מדויק טקסט שלא נכנס לשורה אינו מוצג. שורת כותרת חוזרת יחד עם כל השורות שמעליה.')
  ]
  const columnPage = [hint(named('עמודה', 'עמודות', was.columns)), ...row('רוחב בס״מ', column)]
  const cell = [
    ...row(
      'יישור אנכי',
      sel(
        [
          ['top', 'למעלה'],
          ['middle', 'למרכז'],
          ['bottom', 'למטה']
        ],
        was.valign,
        set('valign')
      )
    ),
    ...row(
      'כיוון הטקסט',
      sel(
        [
          ['none', 'מאוזן'],
          ['down', 'מלמעלה למטה'],
          ['up', 'מלמטה למעלה']
        ],
        was.turn,
        set('turn')
      )
    ),
    el('h3', { class: 'tc-title' }, 'שוליים בתאים שנבחרו'),
    ...pad.rows
  ]
  const fields = [total, height, column, indent, ...tablePad.fields, ...pad.fields]
  const pages = innerTabs(
    [
      ['טבלה', table],
      ['שורה', line],
      ['עמודה', columnPage],
      ['תא', cell]
    ],
    'table-props'
  )
  box('מאפייני טבלה', pages, 'אישור', () => {
    for (const field of fields)
      if (!field.disabled && !field.checkValidity()) {
        field.closest('[role=tabpanel]')?.dispatchEvent(new Event('show-panel'))
        field.reportValidity()
        return false
      }
    const value = field => (field.value === '' ? null : field.valueAsNumber)
    return apply({
      ...now,
      total: value(total),
      height: value(height),
      column: value(column),
      indent: value(indent) || 0,
      tablePad: tablePad.value(),
      pad: pad.value()
    })
  })
  if (tab) pages.querySelectorAll('[role=tabpanel]')[tab]?.dispatchEvent(new Event('show-panel'))
}
