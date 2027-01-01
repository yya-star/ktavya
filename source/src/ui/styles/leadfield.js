// השדה שליד "עד תו לבחירה": אילו תווים מסיימים את הדיבור המתחיל. מוצג רק כשזו הבחירה
import { el } from '../../util.js'
import { shownChars, storedChars } from '../../doc/leadto.js'

/** @param {HTMLSelectElement} select @param {string | null | undefined} stored @param {(v: string) => void} set
 * @param {HTMLElement[]} [along] מה שמוצג ומוסתר יחד עם השדה
 * @param {{ on: string, label: string }} [use] באיזו בחירה השדה מוצג, והשם שלו */
export function leadChars(
  select,
  stored,
  set,
  along = [],
  use = { on: 'until', label: 'התווים שמסיימים את הדיבור המתחיל' }
) {
  const field = el('input', {
    type: 'text',
    class: 'lead-chars',
    maxlength: 10,
    dir: 'ltr',
    value: shownChars(stored),
    title: 'אפשר להקליד כמה תווים. מקף מסיים רק כשיש רווח לפניו ואחריו',
    'aria-label': use.label
  })
  field.addEventListener('change', () => {
    const v = storedChars(field.value)
    field.value = shownChars(v)
    set(v)
  })
  const show = () => [field, ...along].forEach(e => (e.hidden = select.value !== use.on))
  select.addEventListener('change', show)
  show()
  return field
}
