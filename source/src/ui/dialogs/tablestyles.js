// @ts-check
// חלון סגנונות הטבלה: כל הסגנונות והאפשרויות. כל בחירה מוחלת מיד על הטבלה, כדי לראות אותה בדף
import { runCommand } from '../../commands.js'
import { applyLook } from '../../commands/tablestyles.js'
import { LOOKS } from '../../doc/tablelooks.js'
import { el } from '../../util.js'
import { dialog } from '../dom.js'
import { lookButtons, optionBoxes, showLooks } from '../shell/ribbon/tablelooks.js'
import { hint } from './actionForm.js'

/** @param {any} now הסגנון הנוכחי */
export function tableStylesDialog(now) {
  const body = el('div', { class: 'tl-dialog' })
  // הפקודות מחזירות את הסמן למסמך; כאן ממשיכים לבחור בחלון
  const inDialog = (action, field) => {
    action()
    showLooks(body)
    field.focus()
  }
  const names = new Map(LOOKS.map(look => [look.id, look.name]))
  /** @type {HTMLElement[]} */
  const cells = lookButtons(id =>
    inDialog(
      () => applyLook(id),
      cells.find(cell => cell.dataset.look === id)
    )
  )
  const options = optionBoxes()
  options.addEventListener('click', e => {
    const field = e.target instanceof Element && e.target.closest('button')
    if (field) inDialog(() => {}, field)
  })
  body.append(
    el(
      'div',
      { class: 'tl-all', role: 'group', 'aria-label': 'סגנונות טבלה' },
      ...cells.map(cell => el('figure', {}, cell, el('figcaption', {}, names.get(cell.dataset.look))))
    ),
    options,
    hint('גבולות ורקע שנקבעו לתאים מסוימים נשארים מעל הסגנון. "ניקוי" מסיר גם אותם.')
  )
  showLooks(body)
  dialog({
    title: 'סגנונות טבלה',
    size: 'office-tools tl-window',
    body,
    focus: cells.find(cell => cell.dataset.look === now?.look?.id) || cells[0],
    buttons: [
      { label: 'סיום', cls: 'pri' },
      {
        label: 'ניקוי',
        click: () => {
          inDialog(() => runCommand('table_look_clear'), cells[0])
          return false
        }
      }
    ]
  })
}
