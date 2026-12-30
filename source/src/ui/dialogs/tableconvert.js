// @ts-check
// חלונות ההמרה בין טקסט לטבלה
import { el } from '../../util.js'
import { box, hint, row, sel, stop } from './actionForm.js'
import { count, radios } from './tablecells.js'

// בורר המפריד: ערך ריק – סימן פסקה
function separatorChoice(start) {
  const other = /** @type {HTMLInputElement} */ (
    el('input', { type: 'text', maxlength: 1, 'aria-label': 'תו אחר', class: 'tc-other' })
  )
  const common = ['', '\t', ','],
    choice = radios(
      'הפרדה בין התאים',
      [
        ['', 'פסקאות'],
        ['\t', 'טאבים'],
        [',', 'פסיקים'],
        ['other', 'תו אחר:']
      ],
      common.includes(start) ? start : 'other'
    )
  if (!common.includes(start)) other.value = start
  choice.group.lastElementChild?.append(other)
  other.addEventListener('focus', () => {
    const radio = /** @type {HTMLInputElement} */ (choice.group.querySelector('[value=other]'))
    if (radio.checked) return
    radio.checked = true
    radio.dispatchEvent(new Event('change', { bubbles: true }))
  })
  return {
    node: choice.group,
    /** המפריד, או null כשנבחר "תו אחר" בלי תו */
    value: () => (choice.value() === 'other' ? other.value || null : choice.value())
  }
}

/** @param {{ separator: string, columnsOf: (separator: string) => number, rowsOf: (separator: string, columns: number) => number }} text
 * @param {(choice: { separator: string, columns: number, fit: string }) => boolean} apply */
export function textToTableDialog({ separator, columnsOf, rowsOf }, apply) {
  const columns = count(Math.min(63, columnsOf(separator)), 63),
    rows = el('output', {}),
    choice = separatorChoice(separator)
  let fit = 'window'
  const showRows = () => {
    const by = choice.value()
    rows.textContent = by !== null && columns.validity.valid ? String(rowsOf(by, columns.valueAsNumber)) : '–'
  }
  const changed = () => {
    const by = choice.value()
    if (by !== null) columns.value = String(Math.min(63, columnsOf(by)))
    showRows()
  }
  choice.node.addEventListener('change', changed)
  choice.node.addEventListener('input', changed)
  columns.addEventListener('input', showRows)
  showRows()
  box(
    'המרת טקסט לטבלה',
    el(
      'div',
      {},
      el(
        'div',
        { class: 'frm' },
        ...row('מספר עמודות', columns),
        ...row('מספר שורות', rows),
        ...row(
          'רוחב הטבלה',
          sel(
            [
              ['window', 'כל רוחב הדף'],
              ['contents', 'לפי התוכן']
            ],
            fit,
            value => (fit = value)
          )
        )
      ),
      el('h4', { class: 'tc-title' }, 'הפרדה בין התאים לפי'),
      choice.node
    ),
    'המרה',
    () => {
      const by = choice.value()
      if (by === null) return stop('יש להקליד את התו שמפריד בין התאים.')
      return columns.reportValidity() && apply({ separator: by, columns: columns.valueAsNumber, fit })
    }
  )
}

/** @param {(separator: string) => boolean} apply */
export function tableToTextDialog(apply) {
  const choice = separatorChoice('\t')
  box(
    'המרת טבלה לטקסט',
    el(
      'div',
      {},
      el('h4', { class: 'tc-title' }, 'הפרדה בין התאים באמצעות'),
      choice.node,
      hint('כל שורה בטבלה הופכת לפסקה. בהפרדה בפסקאות כל תא הוא פסקה לעצמו.')
    ),
    'המרה',
    () => {
      const by = choice.value()
      return by === null ? stop('יש להקליד את התו שיפריד בין התאים.') : apply(by)
    }
  )
}
