// @ts-check
// "צבעים נוספים…": בחירת צבע חופשי מתוך תפריט
import { el } from '../../util.js'
import { dialog } from '../dom.js'

export const MORE_COLORS = 'צבעים נוספים…'
/** @param {string} title @param {string} value @param {(color: string) => void} apply */
export function pickColor(title, value, apply) {
  const picker = el('input', { type: 'color', value, 'aria-label': title })
  dialog({
    title,
    size: 'small',
    body: el('div', { class: 'office-color' }, picker),
    buttons: [{ label: 'אישור', cls: 'pri', click: () => apply(picker.value) }, { label: 'ביטול' }]
  })
}
