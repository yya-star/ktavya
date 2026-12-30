// @ts-check
// השורה "עיצוב ▾" בחיפוש ובהחלפה: באיזה עיצוב לחפש, ובמה להחליף. נבנית בכל פתיחה מחדש, לפי הסגנונות והצבעים של החיבור
import { docState } from '../../ctx/doc.js'
import { el } from '../../util.js'
import { fontSelect } from '../../doc/fonts.js'
import { hexColor } from '../../doc/colors.js'
import { menu } from '../dom.js'
import { MORE_COLORS, pickColor } from '../dialogs/pickcolor.js'
import { emptyFormat, formatChoices } from './findformat.js'

/** @typedef {'find' | 'repl'} Side */
const MAX_COLORS = 24

/** הצבעים שיש בחיבור, בסדר ההופעה @param {'color' | 'highlight'} kind */
function usedColors(kind) {
  const seen = new Set()
  docState.view.state.doc.descendants(node => {
    for (const m of node.marks) if (m.type.name === kind && seen.size < MAX_COLORS) seen.add(hexColor(m.attrs.color))
    return true
  })
  seen.delete('')
  return [...seen]
}

/** @param {{ find: Record<string, string>, repl: Record<string, string> }} fmt @param {(side: Side) => void} changed
 * @param {() => void} redraw @returns {HTMLElement[]} */
export function formatRow(fmt, changed, redraw) {
  const { paras, heads, chars } = formatChoices(docState.meta)
  const set = (side, key, value) => {
    fmt[side][key] = value
    changed(side)
  }
  /** @param {Side} side @param {string} key @param {string} label @param {string[][]} opts */
  const pick = (side, key, label, opts) => {
    const s = el(
      'select',
      { class: 'rsel', 'aria-label': label, title: label },
      ...opts.map(([k, v]) => el('option', { value: k, selected: fmt[side][key] === k ? true : null }, v))
    )
    s.onchange = () => set(side, key, s.value)
    return s
  }
  const yesNo = (side, key, label, yes, no) =>
    pick(side, key, label + (side === 'find' ? ' לחיפוש' : ' להחלפה'), [
      ['', label + ': לא משנה'],
      [side === 'find' ? 'yes' : 'add', yes],
      [side === 'find' ? 'no' : 'remove', no]
    ])
  const font = side => {
    const s = fontSelect({ empty: side === 'find' ? 'כל גופן' : 'הגופן – בלי שינוי', current: fmt[side].font }, v =>
      set(side, 'font', v || '')
    )
    s.classList.add('rsel')
    s.setAttribute('aria-label', side === 'find' ? 'גופן לחיפוש' : 'גופן להחלפה')
    return s
  }
  const size = side => {
    const i = el('input', {
      type: 'number',
      class: 'ffsize',
      min: 1,
      max: 400,
      step: 0.5,
      value: fmt[side].size,
      placeholder: 'גודל',
      'aria-label': side === 'find' ? 'גודל הגופן לחיפוש' : 'גודל הגופן להחלפה'
    })
    i.onchange = () => set(side, 'size', +i.value > 0 ? String(+i.value) : '')
    return i
  }
  /** @param {Side} side @param {'color' | 'highlight'} kind */
  const colour = (side, kind) => {
    const name = kind === 'color' ? 'צבע הטקסט' : 'הדגשת רקע',
      now = fmt[side][kind],
      own = now.startsWith('#'),
      none = side === 'find' ? 'בלי' : 'הסרה',
      choose = value => {
        set(side, kind, value)
        redraw()
      }
    const button = el(
      'button',
      { type: 'button', class: 'btn sm ffcolor', 'aria-haspopup': 'menu', title: name },
      own ? el('span', { class: 'ffswatch', style: { background: now } }) : null,
      name + ({ '': '', any: ': יש', none: ': ' + none }[now] ?? '') + ' ▾'
    )
    button.onclick = () =>
      menu(button, [
        { label: side === 'find' ? 'לא משנה' : 'בלי שינוי', checked: !now, run: () => choose('') },
        ...(side === 'find' ? [{ label: 'כל צבע', checked: now === 'any', run: () => choose('any') }] : []),
        { label: none, checked: now === 'none', run: () => choose('none') },
        '-',
        ...usedColors(kind).map(color => ({
          label: color,
          swatch: true,
          color,
          checked: now === color,
          run: () => choose(color)
        })),
        '-',
        { label: MORE_COLORS, run: () => pickColor(name, own ? now : '#c00000', c => choose(hexColor(c))) }
      ])
    return button
  }
  const align = side =>
    pick(side, 'align', side === 'find' ? 'יישור לחיפוש' : 'יישור להחלפה', [
      ['', side === 'find' ? 'כל יישור' : 'היישור – בלי שינוי'],
      ['right', 'לימין'],
      ['center', 'למרכז'],
      ['left', 'לשמאל'],
      ['justify', 'לשני הצדדים']
    ])
  /** @param {Side} side */
  const line = side => [
    yesNo(
      side,
      'bold',
      'מודגש',
      side === 'find' ? 'מודגש' : 'הוספת הדגשה',
      side === 'find' ? 'לא מודגש' : 'הסרת הדגשה'
    ),
    yesNo(side, 'italic', 'נטוי', side === 'find' ? 'נטוי' : 'הוספת נטוי', side === 'find' ? 'לא נטוי' : 'הסרת נטוי'),
    yesNo(
      side,
      'underline',
      'קו תחתון',
      side === 'find' ? 'עם קו תחתון' : 'הוספת קו תחתון',
      side === 'find' ? 'בלי קו תחתון' : 'הסרת קו תחתון'
    ),
    font(side),
    size(side),
    colour(side, 'color'),
    colour(side, 'highlight'),
    align(side)
  ]
  const clear = () => {
    Object.assign(fmt.find, emptyFormat().find)
    Object.assign(fmt.repl, emptyFormat().repl)
    redraw()
    changed('find')
  }
  return [
    el(
      'div',
      { class: 'fr' },
      el('span', { class: 'flab' }, 'חיפוש בעיצוב:'),
      pick('find', 'para', 'סגנון פסקה לחיפוש', [['', 'כל סגנון פסקה'], ...paras, ...heads]),
      pick('find', 'char', 'סגנון תו לחיפוש', [['', 'כל סגנון תו'], ['none', 'בלי סגנון תו'], ...chars]),
      ...line('find')
    ),
    el(
      'div',
      { class: 'fr' },
      el('span', { class: 'flab' }, 'החלפה בעיצוב:'),
      pick('repl', 'para', 'סגנון פסקה להחלפה', [['', 'סגנון הפסקה – בלי שינוי'], ...paras, ...heads]),
      pick('repl', 'char', 'סגנון תו להחלפה', [['', 'סגנון התו – בלי שינוי'], ['none', 'הסרת סגנון התו'], ...chars]),
      ...line('repl'),
      el('button', { class: 'btn sm', type: 'button', onclick: clear }, 'בלי עיצוב')
    ),
    el('div', { class: 'hint' }, 'בלי טקסט לחיפוש – נמצא כל הטקסט בעיצוב. שדה החלפה ריק עם עיצוב – רק העיצוב משתנה.')
  ]
}
