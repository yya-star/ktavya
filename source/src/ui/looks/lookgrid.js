// @ts-check
// בחירה מתוך תמונות: רשת של מראות (lookGrid), ושדה בחלון שפותח אותה מעליו (lookField)
import { el } from '../../util.js'
import { HEADING_DECOS } from '../../doc/model.js'
import { CAP_LOOKS } from '../../ornaments/data/caps.js'
import { capThumb, headThumb } from './thumbs.js'

/** @typedef {{ id: string, name: string, thumb: () => HTMLElement }} Look */

/** @param {string} [color] @returns {Look[]} */
export const headLooks = color =>
  Object.entries(HEADING_DECOS).map(([id, name]) => ({ id, name, thumb: () => headThumb(id, 'סימן א', { color }) }))
/** @param {{ lines?: number, color?: string }} [opts] @returns {Look[]} */
export const capLooks = opts =>
  [{ id: '', name: 'בלי מסגרת' }, ...CAP_LOOKS].map(({ id, name }) => ({ id, name, thumb: () => capThumb(id, opts) }))

/** @param {Look[]} looks @param {string} value @param {(id: string) => void} on @param {string} label */
export function lookGrid(looks, value, on, label) {
  const cells = looks.map(({ id, name, thumb }) =>
    el(
      'button',
      {
        ...{ type: 'button', class: 'look-cell', role: 'radio', 'data-look': id, 'aria-checked': String(id === value) },
        ...{ tabindex: id === value ? 0 : -1, onclick: () => choose(id) }
      },
      thumb(),
      el('span', { class: 'look-name' }, name)
    )
  )
  if (!cells.some(c => c.tabIndex === 0)) cells[0].tabIndex = 0
  const choose = id => {
    for (const c of cells) {
      const mine = c.dataset.look === id
      c.setAttribute('aria-checked', String(mine))
      c.tabIndex = mine ? 0 : -1
    }
    on(id)
  }
  const box = el('div', { class: 'look-grid', role: 'radiogroup', 'aria-label': label }, ...cells)
  // חצים בתוך הרשת: בשורה לפי הסדר, ולמעלה ולמטה לפי מספר העמודות שנראה עכשיו
  box.addEventListener('keydown', e => {
    const wide = cells.filter(c => c.offsetTop === cells[0].offsetTop).length,
      step = { ArrowLeft: 1, ArrowRight: -1, ArrowDown: wide, ArrowUp: -wide }[e.key],
      next = step && cells[cells.indexOf(/** @type {any} */ (document.activeElement)) + step]
    if (!step) return
    e.preventDefault()
    next?.focus()
  })
  return box
}

/** שדה בחלון: התמונה של הבחירה, ולחיצה פותחת את כל המראות
 * @param {() => Look[]} looks @param {string} value @param {(id: string) => void} on @param {string} label */
export function lookField(looks, value, on, label) {
  const shown = el('span', { class: 'look-now' }),
    button = el(
      'button',
      {
        ...{ type: 'button', class: 'btn look-field', 'aria-haspopup': 'true', 'aria-expanded': 'false' },
        onclick: () => (panel ? close(true) : open())
      },
      shown,
      el('span', { 'aria-hidden': 'true' }, '▾')
    )
  const wrap = el('span', { class: 'look-wrap' }, button)
  /** @type {HTMLElement | null} */
  let panel = null
  const show = () => {
    const look = looks().find(l => l.id === value)
    shown.replaceChildren(...(look ? [look.thumb()] : []), el('span', { class: 'look-name' }, look?.name || value))
    button.setAttribute('aria-label', label + ': ' + (look?.name || value))
    wrap.dataset.value = value
  }
  const close = back => {
    const was = panel
    panel = null
    if (was?.matches(':popover-open')) was.hidePopover()
    was?.remove()
    button.setAttribute('aria-expanded', 'false')
    if (back) button.focus()
  }
  const open = () => {
    const box = el(
      'div',
      { class: 'look-panel', popover: 'auto' },
      lookGrid(
        looks(),
        value,
        id => {
          value = id
          show()
          close(true)
          on(id)
        },
        label
      )
    )
    panel = box
    wrap.append(box)
    box.addEventListener('toggle', e => /** @type {any} */ (e).newState === 'closed' && panel === box && close(false))
    // Esc סוגר את הרשת בלבד, ולא את החלון שמתחתיה
    box.addEventListener('keydown', e => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      e.stopPropagation()
      close(true)
    })
    box.showPopover()
    const at = button.getBoundingClientRect(),
      { offsetWidth: w, offsetHeight: h } = box,
      below = at.bottom + 4 + h <= innerHeight || at.top < h
    box.style.left = Math.max(6, Math.min(innerWidth - w - 6, at.right - w)) + 'px'
    box.style.top = Math.max(6, below ? Math.min(at.bottom + 4, innerHeight - h - 6) : at.top - h - 4) + 'px'
    button.setAttribute('aria-expanded', 'true')
    const now = /** @type {HTMLElement | null} */ (box.querySelector('[tabindex="0"]'))
    now?.focus()
  }
  show()
  return wrap
}
