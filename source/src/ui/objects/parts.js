// @ts-check
// פקדים שחוזרים בחלונות הציור: צבע עם אפשרות "בלי", גופן וגודל, ומידות בס״מ.
import { el } from '../../util.js'
import { fontSelect } from '../../doc/fonts.js'
import { FONT } from '../../objects/typeset.js'
import { chk } from '../dialogs/controls.js'
import { field } from '../pictures/sizefields.js'

export const line = (...nodes) => el('span', { class: 'pic-line' }, ...nodes)

/** צבע. none – הכיתוב של "בלי" (בלי none תמיד יש צבע)
 * @param {any} s @param {string} key @param {string} label @param {() => void} changed @param {string} [none] @param {string} [start] */
export function colorField(s, key, label, changed, none, start = '#2f5597') {
  const input = el('input', { type: 'color', 'aria-label': label, value: s[key] || start })
  const off = none
    ? chk(
        !s[key],
        on => {
          s[key] = on ? '' : input.value
          changed()
        },
        none
      )
    : null
  input.addEventListener('input', () => {
    s[key] = input.value
    if (off) off.querySelector('input').checked = false
    changed()
  })
  return line(input, off)
}

/** @param {any} s @param {() => void} changed @param {number} [max] */
export function fontFields(s, changed, max = 200) {
  const font = fontSelect({ current: s.font || FONT, attrs: { 'aria-label': 'גופן' } }, v => {
    s.font = v || ''
    changed()
  })
  const size = measure(s, 'size', 'גודל הגופן', 'נק׳', { min: 4, max, step: 1 }, changed)
  return line(font, size)
}

/** מספר @param {any} s @param {string} key @param {string} label @param {string} unit @param {any} range @param {() => void} changed @param {number} [per] כמה יחידות של האובייקט ביחידה של השדה */
export function measure(s, key, label, unit, range, changed, per = 1) {
  const f = field(label, unit, range, v => {
    s[key] = v * per
    changed()
  })
  f.input.value = String(Math.round((s[key] / per) * 100) / 100)
  return f.line
}
/** גובה ורוחב בס״מ @param {any} s @param {() => void} changed */
export const cmFields = (s, changed) => ({
  h: measure(s, 'h', 'גובה בס״מ', 'ס״מ', { min: 0.2, max: 50 }, changed, 10),
  w: measure(s, 'w', 'רוחב בס״מ', 'ס״מ', { min: 0.3, max: 50 }, changed, 10)
})

/** כרטיסי בחירה עם ציור @param {string} label @param {Array<[string, string, string | Node]>} choices @param {string} value @param {(id: string) => void} pick */
export function cards(label, choices, value, pick) {
  const box = el('div', { class: 'obj-cards', role: 'group', 'aria-label': label })
  const mark = id => {
    for (const c of box.children) c.setAttribute('aria-pressed', String(c.dataset.id === id))
  }
  for (const [id, name, figure] of choices)
    box.append(
      el(
        'button',
        {
          type: 'button',
          class: 'obj-card',
          'data-id': id,
          title: name,
          'aria-label': name,
          onclick: () => {
            mark(id)
            pick(id)
          }
        },
        typeof figure === 'string' ? el('span', { class: 'obj-fig', html: figure }) : figure
      )
    )
  mark(value)
  return box
}
