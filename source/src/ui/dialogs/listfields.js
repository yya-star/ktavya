// @ts-check
// שדות משותפים לחלונות של הרשימות (lists.js, listlevels.js)
import { el } from '../../util.js'
import { NUMBER_FMTS } from '../../doc/listformat.js'
import { chk, num, row, sel } from './controls.js'

/** @typedef {import('../../doc/listformat.js').ListLevel} ListLevel */

export const FMT_OPTIONS = Object.entries(NUMBER_FMTS).map(([k, f]) => [k, f.name])
const TW = 1440 / 2.54 // יחידות של Word בסנטימטר
export const toCm = tw => Math.round((tw / TW) * 100) / 100
export const fromCm = cm => Math.round(cm * TW)
export const JC = [
  ['', 'לימין'],
  ['center', 'למרכז'],
  ['end', 'לשמאל']
]
export const SUFF = [
  ['tab', 'טאב'],
  ['space', 'רווח'],
  ['nothing', 'כלום']
]
export const frame = (/** @type {any[]} */ ...rows) => el('div', { class: 'frm' }, ...rows.flat())

/** שדות הצבע והגודל של התווית @param {ListLevel} d @param {() => void} changed @returns {any[]} */
export function lookFields(d, changed) {
  const color = el('input', {
      type: 'color',
      value: d.color || '#000000',
      'aria-label': 'צבע התווית',
      oninput: () => {
        d.color = color.value
        own.querySelector('input').checked = true
        changed()
      }
    }),
    own = chk(
      !!d.color,
      on => {
        d.color = on ? color.value : undefined
        changed()
      },
      'צבע משלה'
    ),
    size = num(
      d.size,
      v => {
        d.size = v
        changed()
      },
      0.5,
      1,
      200
    )
  size.placeholder = 'רגיל'
  return [
    ...row('גודל (נק׳)', size),
    ...row(
      'הדגשה',
      sel(
        [
          ['', 'רגילה'],
          ['1', 'מודגש'],
          ['0', 'בלי הדגשה']
        ],
        d.bold == null ? '' : String(+d.bold),
        v => {
          d.bold = v === '' ? undefined : v === '1'
          changed()
        }
      )
    ),
    ...row('צבע', el('div', { class: 'list-color' }, own, color))
  ]
}
/** דוגמה שמתעדכנת עם השדות @param {() => HTMLElement} make */
export function live(make) {
  const place = el('div', { class: 'list-live', 'aria-hidden': 'true' }),
    draw = () => place.replaceChildren(make())
  draw()
  return { place, draw }
}
