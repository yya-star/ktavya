// @ts-check
// חלונות קטנים של מבנה הטבלה: פיצול תאים ומחיקת תאים
import { el } from '../../util.js'
import { box, hint, row } from './actionForm.js'

/** שדה מספר שלם בטווח
 * @param {number} value @param {number} max */
export const count = (value, max) =>
  /** @type {HTMLInputElement} */ (
    el('input', { type: 'number', dir: 'ltr', min: 1, max, step: 1, value, required: true })
  )

/** בחירה אחת מכמה אפשרויות
 * @param {string} label @param {Array<[string, string]>} options @param {string} chosen */
export function radios(label, options, chosen) {
  const name = 'ky-radio-' + options.map(([key]) => key).join('-')
  const group = el(
    'div',
    { class: 'radio-list', role: 'radiogroup', 'aria-label': label },
    ...options.map(([value, text]) =>
      el(
        'label',
        {},
        el('input', { type: 'radio', name, value, checked: value === chosen ? true : null }),
        el('span', {}, text)
      )
    )
  )
  return { group, value: () => /** @type {HTMLInputElement} */ (group.querySelector('input:checked')).value }
}

/** @param {{ columns: number, rows: number, several: boolean }} start
 * @param {(columns: number, rows: number, merge: boolean) => boolean} apply */
export function splitDialog(start, apply) {
  const columns = count(start.columns, 63),
    rows = count(start.rows, 100)
  const merge = /** @type {HTMLInputElement} */ (
    el('input', { type: 'checkbox', checked: start.several ? true : null, disabled: start.several ? null : true })
  )
  box(
    'פיצול תאים',
    el(
      'div',
      {},
      el('div', { class: 'frm' }, ...row('מספר עמודות', columns), ...row('מספר שורות', rows)),
      el('label', { class: 'chk-line' }, merge, el('span', {}, 'מיזוג התאים לפני הפיצול')),
      hint('התוכן נשאר בחלק הראשון של התא.')
    ),
    'פיצול',
    () => {
      if (!columns.reportValidity() || !rows.reportValidity()) return false
      return apply(columns.valueAsNumber, rows.valueAsNumber, merge.checked)
    }
  )
}

/** @param {(kind: string) => boolean} apply */
export function deleteDialog(apply) {
  const choice = radios(
    'מה למחוק',
    [
      ['right', 'הזזת התאים ימינה'],
      ['up', 'הזזת התאים למעלה'],
      ['row', 'מחיקת שורה שלמה'],
      ['column', 'מחיקת עמודה שלמה']
    ],
    'right'
  )
  box(
    'מחיקת תאים',
    el('div', {}, choice.group, hint('בהזזה תוכן התאים הבאים תופס את מקום התאים שנמחקו, ובסוף נשארים תאים ריקים.')),
    'מחיקה',
    () => apply(choice.value())
  )
}
