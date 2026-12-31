// @ts-check
// בחירת צבע של עיטור, מסגרת או רקע: הצבעים המוכנים, וצבע אחר
import { el } from '../../util.js'

/** @param {string} value @param {(c: string) => void} on @param {string[][]} colors צבע ושם
 * @param {string} [label] שם השדה לקוראי מסך */
export function colorField(value, on, colors, label = 'צבע') {
  const custom = el('input', { type: 'color', value, title: 'צבע אחר', 'aria-label': 'צבע אחר' }),
    buttons = colors.map(([c, name]) =>
      el('button', {
        type: 'button',
        class: 'dcp-color',
        title: name,
        'aria-label': name,
        style: { background: c },
        onclick: () => pick(c)
      })
    )
  const mark = c => buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(colors[i][0] === c)))
  const pick = c => {
    custom.value = c
    mark(c)
    on(c)
  }
  custom.addEventListener('input', () => pick(custom.value))
  mark(value)
  return el('div', { class: 'dcp-colors', role: 'group', 'aria-label': label }, ...buttons, custom)
}
