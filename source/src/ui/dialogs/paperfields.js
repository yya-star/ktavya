// השדות של הנייר: כיוון, גודל מוכן ומידות. משותפים לחלון הגדרת העמוד; draft הוא { w, h } במ״מ
import { PAPER_GROUPS, PAGE_SIZES, paperName, sizeText } from '../../doc/papersizes.js'
import { el } from '../../util.js'
import { row } from './controls.js'

const wide = d => d.w > d.h
const turn = d => ([d.w, d.h] = [d.h, d.w])

/** לאורך או לרוחב @param {any} draft @param {() => void} changed */
export function orientRow(draft, changed) {
  const seq = 'ps-orient-' + Math.random().toString(36).slice(2, 7)
  const choice = (value, label) => {
    const input = el('input', { type: 'radio', name: seq, value })
    input.addEventListener('change', () => {
      if (wide(draft) !== (value === 'landscape')) turn(draft)
      changed()
    })
    return el(
      'label',
      { class: 'ps-orient ' + value },
      input,
      el('i', { 'aria-hidden': 'true' }),
      el('span', {}, label)
    )
  }
  const box = el(
    'div',
    { class: 'ps-orients', role: 'radiogroup', 'aria-label': 'כיוון' },
    choice('portrait', 'לאורך'),
    choice('landscape', 'לרוחב')
  )
  const show = () => {
    const now = wide(draft) ? 'landscape' : 'portrait'
    for (const input of box.querySelectorAll('input')) input.checked = input.value === now
  }
  show()
  return { nodes: [el('label', { class: 'l' }, 'כיוון'), box], show }
}

/** גודל מוכן, ורוחב וגובה @param {any} draft @param {() => void} changed */
export function paperRows(draft, changed) {
  const list = el(
      'select',
      {},
      ...PAPER_GROUPS.map(([name, sizes]) =>
        el(
          'optgroup',
          { label: name },
          ...sizes.map(([size, [w, h]]) => el('option', { value: size }, size + '  ' + sizeText(w, h)))
        )
      ),
      el('option', { value: '' }, 'גודל מותאם אישית')
    ),
    field = k => {
      const input = el('input', { type: 'number', min: 40, max: 1500, step: 'any', required: true, 'data-k': k })
      input.addEventListener('input', () => {
        if (!(+input.value > 0)) return
        draft[k] = +input.value
        list.value = paperName(draft.w, draft.h)
        changed()
      })
      return input
    },
    w = field('w'),
    h = field('h')
  const show = () => {
    w.value = draft.w
    h.value = draft.h
    list.value = paperName(draft.w, draft.h)
  }
  list.addEventListener('change', () => {
    const size = PAGE_SIZES[list.value]
    if (!size) return
    // הכיוון שנבחר נשאר. מעטפה רחבה מטבעה
    const flip = wide(draft) && size[0] < size[1]
    ;[draft.w, draft.h] = flip ? [size[1], size[0]] : size
    show()
    changed()
  })
  show()
  return {
    nodes: [
      ...row('גודל הנייר', list),
      ...row('רוחב', el('span', { class: 'ps-mm' }, w, ' מ״מ')),
      ...row('גובה', el('span', { class: 'ps-mm' }, h, ' מ״מ'))
    ],
    show
  }
}
