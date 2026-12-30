// @ts-check
// תיבות גובה השורה ורוחב העמודה בסרגל, בס״מ, לשורות ולעמודות שנבחרו. תיבה ריקה – הערכים שלהן שונים
import { setColumnWidth, setRowHeight, sizesNow } from '../../../commands/tablesize.js'
import { docState } from '../../../ctx/doc.js'
import { el } from '../../../util.js'
import { TABLE_ICONS } from './tableicons.js'

const FIELDS = {
  height: { label: 'גובה', title: 'גובה השורה בס״מ; 0 – לפי התוכן', icon: TABLE_ICONS.height, set: setRowHeight },
  width: { label: 'רוחב', title: 'רוחב העמודה בס״מ', icon: TABLE_ICONS.width, set: setColumnWidth }
}

function field(key) {
  const { label, title, icon, set } = FIELDS[key]
  const input = /** @type {HTMLInputElement} */ (
    el('input', {
      type: 'number',
      dir: 'ltr',
      min: 0,
      max: 50,
      step: 0.1,
      class: 'ts-value',
      title,
      'aria-label': title,
      'data-table-size': key
    })
  )
  const apply = () => {
    if (input.value !== input.dataset.shown && input.value !== '' && input.validity.valid) set(input.valueAsNumber)
    showTableSize()
  }
  input.addEventListener('focus', () => input.select())
  // החצים שבתיבה משנים מיד; בהקלדה מחכים ל־Enter או ליציאה מהתיבה
  input.addEventListener('change', apply)
  input.addEventListener('keydown', e => {
    if (e.key !== 'Enter' && e.key !== 'Escape') return
    e.preventDefault()
    e.stopPropagation()
    if (e.key === 'Enter') apply()
    else input.value = input.dataset.shown || ''
    docState.view?.focus()
  })
  return el('label', { class: 'ts-line' }, el('span', { class: 'ic-s', html: icon }), label, input)
}

export const tableSizeBox = () => el('div', { class: 'ts-box' }, field('height'), field('width'))

/** הערכים של הבחירה הנוכחית */
export function showTableSize() {
  /** @type {NodeListOf<HTMLInputElement>} */
  const inputs = document.querySelectorAll('.ribbon [data-table-size]')
  if (!inputs.length || !docState.view) return
  const sizes = sizesNow(docState.view)
  for (const input of inputs) {
    const value = sizes?.[/** @type {'height' | 'width'} */ (input.dataset.tableSize)]
    input.disabled = !sizes || !!docState.activeInner
    input.dataset.shown = value == null ? '' : String(value)
    input.value = input.dataset.shown
  }
}
