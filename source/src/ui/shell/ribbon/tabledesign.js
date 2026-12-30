// @ts-check
// הכלים של עיצוב הטבלה בסרגל: סגנונות ואפשרויות (tablelooks.js), העט לגבולות, ותשעת המקומות של הטקסט בתא
import { CELL_PLACES } from '../../../commands/cellalign.js'
import { pen } from '../../../commands/tableborders.js'
import { commands, runCommand } from '../../../commands.js'
import { LINE_WIDTHS } from '../../../doc/paraborders.js'
import { docState } from '../../../ctx/doc.js'
import { el } from '../../../util.js'
import { menu } from '../../dom.js'
import { textColors } from '../../textcolors.js'
import { cmdIcon } from '../../icons.js'
import { lookGallery, optionBoxes, showLooks } from './tablelooks.js'

const keep = e => e.preventDefault()
const STYLES = [
  ['single', 'קו רצוף'],
  ['dashed', 'קו מקווקו'],
  ['dotted', 'קו נקודות'],
  ['double', 'קו כפול'],
  ['none', 'ללא קו']
]

/** בחירת סוג הקו, העובי והצבע. הבחירה משותפת לסרגל, לחלון הגבולות ולמברשת @param {() => void} [changed] */
export function penControls(changed = () => {}) {
  const style = el('select', { title: 'סוג הקו', 'aria-label': 'סוג הקו', 'data-pen': 'style' })
  for (const [value, label] of STYLES) style.append(el('option', { value }, label))
  const width = el('select', { title: 'עובי הקו', 'aria-label': 'עובי הקו', 'data-pen': 'width' })
  for (const value of LINE_WIDTHS) width.append(el('option', { value }, value + ' נק׳'))
  const more = el('input', {
    type: 'color',
    class: 'pen-more',
    tabindex: -1,
    'aria-label': 'צבע אחר לקו',
    oninput: () => setColor(more.value)
  })
  const color = el('button', {
    type: 'button',
    class: 'rb pen-color',
    title: 'צבע הקו',
    'aria-label': 'צבע הקו',
    'aria-haspopup': 'menu',
    onmousedown: keep,
    onclick: () =>
      menu(color, [
        ...textColors.map(([value, label]) => ({ label, color: value, swatch: true, run: () => setColor(value) })),
        '-',
        { label: 'צבעים נוספים…', run: () => more.click() }
      ])
  })
  color.append(el('span', { class: 'pen-line' }), el('span', { class: 'lbl' }, 'צבע הקו'))
  const setColor = value => {
    pen.color = value
    update()
  }
  style.addEventListener('change', () => {
    pen.style = style.value
    update()
  })
  width.addEventListener('change', () => {
    pen.width = Number(width.value)
    update()
  })
  const box = el('div', { class: 'pen-tools' }, style, width, el('span', { class: 'pen-color-box' }, color, more))
  const update = () => {
    showPen()
    changed()
  }
  showPen(box)
  return box
}

/** הערכים של העט, בכל המקומות שבהם הוא מוצג */
function showPen(root = document) {
  /** @type {NodeListOf<HTMLSelectElement>} */
  const fields = root.querySelectorAll('[data-pen]')
  for (const field of fields) field.value = String(pen[field.dataset.pen === 'style' ? 'style' : 'width'])
  /** @type {NodeListOf<HTMLElement>} */
  const lines = root.querySelectorAll('.pen-line')
  for (const line of lines) line.style.background = pen.color
}

const cellPlaces = () =>
  el(
    'div',
    { class: 'cell-places', role: 'group', 'aria-label': 'מקום הטקסט בתא' },
    ...CELL_PLACES.map(id => {
      const command = commands.get(id)
      return el('button', {
        type: 'button',
        class: 'rb',
        'data-cmd': id,
        title: command.name,
        'aria-label': command.name,
        onmousedown: keep,
        onclick: () => runCommand(id),
        html: '<span class="ic-s">' + cmdIcon(command) + '</span>'
      })
    })
  )

/** @type {Record<string, () => HTMLElement>} */
export const TABLE_TOOLS = {
  tableoptions: optionBoxes,
  tablelooks: lookGallery,
  tablepen: () => penControls(() => docState.view?.focus()),
  cellplaces: cellPlaces
}

/** הסימונים לפי הטבלה שבה הסמן */
export const showTableDesign = () => showLooks()
