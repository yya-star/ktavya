import { el } from '../../util.js'
import { dialog, toast } from '../dom.js'
export { row, sel } from './controls.js'
export const stop = msg => {
  toast(msg)
  return false
}
export const box = (title, body, action, click) =>
  dialog({
    title,
    size: 'office-tools',
    body,
    buttons: [{ label: action, cls: 'pri', click }, { label: 'ביטול' }]
  })
export const hint = text => el('p', { class: 'hint' }, text)
