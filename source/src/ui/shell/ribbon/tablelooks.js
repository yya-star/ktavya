// @ts-check
// גלריית סגנונות הטבלה ותיבות האפשרויות שלה, בסרגל ובחלון. התמונה הקטנה מחושבת מאותם נתונים של הטבלה עצמה
import { applyLook, lookNow, LOOK_OPTIONS } from '../../../commands/tablestyles.js'
import { commands, runCommand } from '../../../commands.js'
import { wordCommandLimit } from '../../../commands/availability.js'
import { docState } from '../../../ctx/doc.js'
import { readLine } from '../../../doc/tableedges.js'
import { lookFace } from '../../../doc/tableface.js'
import { LOOKS, lookText, readLook } from '../../../doc/tablelooks.js'
import { el } from '../../../util.js'

const keep = e => e.preventDefault()
const SIZE = 5,
  W = 11,
  H = 7

/** תמונה של טבלה 5×5 בסגנון הזה @param {string} text המאפיין look @returns {string} */
export function lookPicture(text) {
  const style = readLook(text)
  if (!style) return ''
  const fills = [],
    lines = [],
    words = []
  for (let row = 0; row < SIZE; row++)
    for (let col = 0; col < SIZE; col++) {
      const cell = { row, col, rowspan: 1, colspan: 1 },
        face = lookFace({ width: SIZE, height: SIZE }, cell, style, style.parts.has('header') ? 1 : 0)
      const right = 1 + (SIZE - col) * W,
        left = right - W,
        top = 1 + row * H,
        bottom = top + H
      if (face.fill) fills.push(`<rect x="${left}" y="${top}" width="${W}" height="${H}" fill="${face.fill}"/>`)
      words.push(
        `<path d="M${left + 2.5} ${top + H / 2}h${W - 5}" stroke="${face.ink || '#444'}" stroke-width="${face.bold ? 1.7 : 0.9}"/>`
      )
      const paths = {
        top: `M${left} ${top}h${W}`,
        bottom: `M${left} ${bottom}h${W}`,
        start: `M${right} ${top}v${H}`,
        end: `M${left} ${top}v${H}`
      }
      for (const [side, d] of Object.entries(paths)) {
        const line = readLine(face.lines[side])
        if (line)
          lines.push(
            `<path d="${d}" stroke="${line.color}" stroke-width="${Math.max(0.6, Math.min(1.6, line.width))}"/>`
          )
      }
    }
  return `<svg class="tl-pic" aria-hidden="true" viewBox="0 0 ${SIZE * W + 2} ${SIZE * H + 2}">${fills.join('')}${lines.join('')}${words.join('')}</svg>`
}

/** @param {string} id @param {string} name @param {(id: string) => any} pick */
function lookButton(id, name, pick) {
  const button = el('button', {
    type: 'button',
    class: 'tl-cell',
    'data-look': id,
    title: name,
    'aria-label': name,
    onmousedown: keep,
    onclick: () => pick(id)
  })
  return button
}

/** כל הסגנונות @param {(id: string) => any} [pick] */
export const lookButtons = (pick = applyLook) => LOOKS.map(({ id, name }) => lookButton(id, name, pick))

/** @param {string} part */
function optionBox(part) {
  const command = commands.get('table_opt_' + part)
  return el(
    'button',
    {
      type: 'button',
      class: 'rb lblb rb-check',
      role: 'checkbox',
      'aria-checked': 'false',
      'data-cmd': command.id,
      'data-look-part': part,
      title: command.desc,
      onmousedown: keep,
      onclick: () => runCommand(command.id)
    },
    el('span', { class: 'cbx', 'aria-hidden': 'true' }),
    el('span', { class: 'lbl' }, command.short)
  )
}
export const optionBoxes = () => el('div', { class: 'tl-options' }, ...LOOK_OPTIONS.map(([part]) => optionBox(part)))

/** הגלריה בסרגל: שורה של סגנונות, והחץ פותח את כולם */
export function lookGallery() {
  return el(
    'div',
    { class: 'tl-gallery', role: 'group', 'aria-label': 'סגנונות טבלה' },
    el('div', { class: 'tl-strip' }, ...lookButtons()),
    el(
      'button',
      {
        type: 'button',
        class: 'rb tl-more',
        'data-cmd': 'table_styles',
        title: 'כל סגנונות הטבלה',
        'aria-label': 'כל סגנונות הטבלה',
        onmousedown: keep,
        onclick: () => runCommand('table_styles')
      },
      '▾'
    )
  )
}

/** התמונות והסימון לפי הטבלה שבה הסמן @param {ParentNode} [root] */
export function showLooks(root = document) {
  /** @type {NodeListOf<HTMLElement>} */
  const cells = root.querySelectorAll('.tl-cell')
  /** @type {NodeListOf<HTMLElement>} */
  const boxes = root.querySelectorAll('[data-look-part]')
  if (!cells.length && !boxes.length) return
  const now = lookNow(docState.activeView()?.state),
    limit = !!wordCommandLimit('table_styles', docState)
  for (const cell of cells) {
    const text = lookText(cell.dataset.look || '', now?.parts)
    if (cell.dataset.shown !== text) {
      cell.dataset.shown = text
      cell.innerHTML = lookPicture(text)
    }
    cell.toggleAttribute('disabled', limit)
    cell.setAttribute('aria-pressed', String(now?.look.id === cell.dataset.look))
  }
  for (const box of boxes) box.setAttribute('aria-checked', String(!!now?.parts.has(box.dataset.lookPart || '')))
}
