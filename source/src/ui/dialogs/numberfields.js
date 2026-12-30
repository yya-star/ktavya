// השדות של מספור העמודים, לחלון "עיצוב מספרי עמודים" ולמאפייני המקטע
import { PAGE_FORMATS } from '../../doc/pagenumbers.js'
import { el } from '../../util.js'
import { num, row, sel } from './controls.js'

/** צורת המספר. asDoc – הצורה של החיבור, כשהשדה הוא של מקטע ויכול להיות כמו בו
 * @param {string | null} value @param {(fmt: string | null) => void} set @param {string} [asDoc] */
export const formatSelect = (value, set, asDoc) =>
  sel(
    [
      ...(asDoc ? [['', 'כמו בחיבור (' + (PAGE_FORMATS[asDoc] || PAGE_FORMATS.heb).name + ')']] : []),
      ...Object.entries(PAGE_FORMATS).map(([k, f]) => [k, f.name])
    ],
    value || (asDoc ? '' : 'heb'),
    v => set(v || null)
  )

/** ממשיך מהמקטע הקודם, או מתחיל במספר @param {number | null} value @param {(start: number | null) => void} set
 * @param {string} name שם לקבוצת הבחירה */
export function startRow(value, set, name) {
  let start = value ?? 1
  const field = num(
    start,
    v => {
      start = Math.max(0, Math.round(v ?? 1))
      set(start)
    },
    1,
    0,
    9999
  )
  field.setAttribute('aria-label', 'מתחיל במספר')
  field.disabled = value == null
  const choice = (label, on, more) => {
    const input = el('input', { type: 'radio', name, checked: on || null })
    input.addEventListener('change', () => {
      field.disabled = !more
      set(more ? start : null)
    })
    return el('label', { class: 'pn-choice' }, input, el('span', {}, label), more ? field : null)
  }
  return row(
    'המספור',
    el(
      'div',
      { class: 'pn-start', role: 'radiogroup', 'aria-label': 'המספור' },
      choice('ממשיך מהמקטע הקודם', value == null, false),
      choice('מתחיל ב־', value != null, true)
    )
  )
}
