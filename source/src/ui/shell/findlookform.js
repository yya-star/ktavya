// @ts-check
// "עוד עיצוב": טבלה של כל סוגי העיצוב, עם עמודה לחיפוש ועמודה להחלפה
import { el } from '../../util.js'
import { docState } from '../../ctx/doc.js'
import { fontSelect } from '../../doc/fonts.js'
import { textColors } from '../textcolors.js'
import { TEXT_LOOKS, PARA_LOOKS, usedColors } from './findlook.js'

const HIGHLIGHT_COLORS = [
  ['#fff2a8', 'צהוב'],
  ['#c8f0c8', 'ירוק'],
  ['#c8e4ff', 'תכלת'],
  ['#ffd0dc', 'ורוד']
]

/** @param {{ find: Record<string, string>, repl: Record<string, string> }} fmt
 * @param {(side: 'find' | 'repl') => void} changed @param {boolean} open @param {(open: boolean) => void} toggled */
export function lookForm(fmt, changed, open, toggled) {
  const used = usedColors(docState.view.state.doc)
  const field = (look, side) => {
    if (side === 'repl' && look.side === 'find') return el('span', { class: 'hint' }, 'לחיפוש בלבד')
    const name = `${look.label} ${side === 'find' ? 'לחיפוש' : 'להחלפה'}`
    const set = v => {
      fmt[side][look.key] = v
      changed(side)
    }
    const value = fmt[side][look.key]
    const attrs = { class: 'rsel', 'aria-label': name, title: name }
    const empty = side === 'find' ? 'לא משנה' : 'בלי שינוי'
    if (look.kind === 'font') return fontSelect({ empty, current: value, attrs }, set)
    if (look.kind === 'number') {
      const input = el('input', {
        ...attrs,
        type: 'number',
        step: 'any',
        min: look.min ?? 0,
        placeholder: empty,
        value
      })
      input.addEventListener('change', () => set(input.validity.valid ? input.value : ''))
      return input
    }
    const opts = [['', empty]]
    if (look.kind === 'color') {
      if (side === 'find') opts.push(['*', 'צבע כלשהו'])
      opts.push(['none', 'בלי צבע'])
      const known = look.key === 'color' ? textColors : HIGHLIGHT_COLORS
      const here = used[look.key].filter(c => !known.some(([k]) => k.toLowerCase() === c.toLowerCase()))
      opts.push(...known, ...here.map(c => [c, c]))
    } else {
      if (side === 'find' && look.any) opts.push(['*', 'כלשהו'])
      if (look.none) opts.push(['none', 'בלי'])
      opts.push(...look.opts)
    }
    const s = el(
      'select',
      attrs,
      ...opts.map(([k, v]) => el('option', { value: k, selected: k === value ? true : null }, v))
    )
    s.addEventListener('change', () => set(s.value))
    return s
  }
  const part = (title, looks) => [
    el('b', {}, title),
    el('span', { class: 'hint' }, 'לחיפוש'),
    el('span', { class: 'hint' }, 'להחלפה'),
    ...looks.flatMap(look => [el('span', { class: 'flab' }, look.label), field(look, 'find'), field(look, 'repl')])
  ]
  const box = el(
    'details',
    { class: 'flooks', open: open ? true : null },
    el('summary', {}, 'עוד עיצוב: גופן, גודל, צבע, סימון ופסקה'),
    el('div', { class: 'flook-grid' }, ...part('טקסט', TEXT_LOOKS), ...part('פסקה', PARA_LOOKS))
  )
  box.addEventListener('toggle', () => toggled(box.open))
  return box
}
