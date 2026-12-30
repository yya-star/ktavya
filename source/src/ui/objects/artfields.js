// @ts-check
// השדות של כתב מעוצב: הטקסט, המראה, הקשת, הצבעים והגופן. הגודל נקבע מגודל האותיות.
import { el } from '../../util.js'
import { chk, row } from '../dialogs/controls.js'
import { cards, colorField, fontFields, line, measure } from './parts.js'

const letter = body =>
  `<svg viewBox="0 0 40 34" width="40" height="34" aria-hidden="true" font-size="28" font-weight="700" text-anchor="middle" font-family="'Frank Ruhl Libre',serif">${body}</svg>`
const at = (more, x = 20, y = 26) => `<text x="${x}" y="${y}" ${more}>א</text>`
const [FILL, EDGE] = ['#2f5597', '#1b2f52']
const ARTS = [
  ['plain', 'מלא', letter(at(`fill="${FILL}"`))],
  ['outline', 'מלא עם קו מתאר', letter(at(`fill="#dceaf7" stroke="${FILL}"`))],
  ['hollow', 'קו מתאר בלבד', letter(at(`fill="none" stroke="${FILL}"`))],
  ['shadow', 'עם צל', letter(at('fill="#b3b3b3"', 22, 28) + at(`fill="${FILL}"`))],
  [
    'block',
    'אותיות עבות',
    letter([3, 2, 1].map(d => at(`fill="${EDGE}"`, 20 + d, 26 + d)).join('') + at(`fill="${FILL}"`))
  ],
  [
    'double',
    'מסגרת כפולה',
    letter(
      at(`fill="${EDGE}" stroke="${EDGE}" stroke-width="4"`) +
        at('fill="#fff" stroke="#fff" stroke-width="2"') +
        at(`fill="${FILL}"`)
    )
  ]
]
const curve = d =>
  `<svg viewBox="0 0 40 24" width="40" height="24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="${d}"/></svg>`
const WARPS = [
  ['none', 'שורה ישרה', curve('M5 12h30')],
  ['up', 'קשת למעלה', curve('M5 18Q20 0 35 18')],
  ['down', 'קשת למטה', curve('M5 6Q20 24 35 6')],
  ['wave', 'גל', curve('M4 13Q12 3 20 12T36 11')]
]

/** @param {any} s @param {() => void} changed */
export function artFields(s, changed) {
  const text = el('textarea', { rows: 2, dir: 'auto', 'aria-label': 'הטקסט' })
  text.value = s.text
  text.addEventListener('input', () => {
    s.text = text.value
    changed()
  })
  const set = key => id => {
    s[key] = id
    changed()
  }
  const flag = (key, label) =>
    chk(
      s[key],
      on => {
        s[key] = on
        changed()
      },
      label
    )
  return {
    body: el(
      'div',
      { class: 'frm' },
      el('div', { class: 'pic-wide' }, text),
      ...row('סגנון', cards('סגנון', /** @type {any} */ (ARTS), s.art, set('art'))),
      ...row('צורת השורה', cards('צורת השורה', /** @type {any} */ (WARPS), s.warp, set('warp'))),
      ...row('גופן וגודל', fontFields(s, changed)),
      ...row('הדגשה', line(flag('bold', 'מודגש'), flag('italic', 'נטוי'))),
      ...row('צבע האותיות', colorField(s, 'fill', 'צבע האותיות', changed)),
      ...row('צבע הקו', colorField(s, 'stroke', 'צבע הקו', changed)),
      ...row('עובי הקו', measure(s, 'sw', 'עובי הקו', 'נק׳', { min: 0.25, max: 20, step: 0.25 }, changed))
    ),
    focus: text,
    note: made =>
      made.text.trim()
        ? `גובה ${Math.round(made.h) / 10} ורוחב ${Math.round(made.w) / 10} ס״מ, לפי גודל הגופן. כתב רחב מהעמוד מוקטן לרוחבו.`
        : 'כתבו את הטקסט.'
  }
}
