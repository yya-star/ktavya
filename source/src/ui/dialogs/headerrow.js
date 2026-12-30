// שורה אחת בחלון הכותרות: שלושה אזורים, ובכל אחד עד שלוש שורות של טקסט ושדות. הטקסט נשמר ב־Z, והשורות מופרדות ב־\n
import { ZONE_LINES, threeOf } from '../../doc/headers.js'
import { el } from '../../util.js'

const NAMES = ['ימין', 'מרכז', 'שמאל']

/** @param {any} Z @param {'top' | 'bottom'} part @param {'odd' | 'even' | 'first'} kind
 * @param {{ focus: (input: HTMLInputElement) => void, change: () => void }} on */
export function headerRow(Z, part, kind, on) {
  const label = part === 'top' ? 'כותרת עליונה' : 'כותרת תחתונה',
    lines = threeOf(Z, part, kind).map(t => t.split('\n')),
    /** @type {HTMLInputElement[][]} שורה ← שלושת האזורים שלה */
    inputs = [],
    box = el('div', { class: 'hfz-lines' })
  const write = () => {
    Z[part] ||= {}
    Z[part][kind] = [0, 1, 2].map(i =>
      inputs
        .map(row => row[i].value)
        .join('\n')
        .replace(/\n+$/, '')
    )
  }
  const add = () => {
    const n = inputs.length,
      row = NAMES.map((name, i) => {
        const title = label + ' – ' + name + (n ? ', שורה ' + (n + 1) : ''),
          input = el('input', {
            type: 'text',
            dir: 'rtl',
            value: lines[i][n] || '',
            placeholder: name,
            'aria-label': title
          })
        input.addEventListener('focus', () => on.focus(input))
        input.addEventListener('input', () => {
          write()
          on.change()
        })
        Object.assign(input, { _zone: [part, kind, i], _name: title })
        return input
      })
    inputs.push(row)
    box.append(el('div', { class: 'hfz-row' }, el('span', { class: 'hfz-label' }, n ? '' : label), ...row))
    more.hidden = inputs.length >= ZONE_LINES
    return row
  }
  const more = el(
    'button',
    {
      type: 'button',
      class: 'btn sm hfz-more',
      title: 'שורה נוספת ב' + label,
      onclick: () => add()[1].focus()
    },
    '+ שורה'
  )
  for (let n = Math.max(1, ...lines.map(l => l.length)); inputs.length < Math.min(n, ZONE_LINES);) add()
  return {
    el: el('div', { class: 'hfz-part' }, box, more),
    get inputs() {
      return inputs.flat()
    },
    /** מוסיף טקסט במקום הסמן של שדה @param {HTMLInputElement} input @param {string} text */
    put(input, text) {
      const a = input.selectionStart ?? input.value.length,
        b = input.selectionEnd ?? a
      input.value = input.value.slice(0, a) + text + input.value.slice(b)
      write()
      input.focus()
      input.setSelectionRange(a + text.length, a + text.length)
    }
  }
}
