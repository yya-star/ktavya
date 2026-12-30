// השדות של עיצוב האותיות, המסגרת והמספור בחלון הסגנון. נכתבים לטיוטה (d), ולסגנון – רק ב"עדכון" (stylecard.js)
import { el, HEADING_FORMATS, NUMBER_FORMS, PARA_NUM_FORMATS } from '../../util.js'
import { headInk } from '../../ornaments/looks.js'
import { headLooks, lookField } from '../looks/lookgrid.js'
import { commands } from '../../commands.js'
import { keyName } from '../../editor/notes.js'
import { checksLine, chk, num, recordKey, row, sel, txt } from '../dialogs/controls.js'
import { keyWarning } from '../dialogs/settings/keys.js'
import { frameSection, tabsSection } from '../dialogs/paraframe.js'
import { TRACK } from '../../doc/spacing.js'
import { wordSpaceField } from '../dialogs/spacingfields.js'
import { STYLE_LANGS } from '../../doc/paraframe.js'

const LOOK = [
  'italic',
  'underline',
  'color',
  'track',
  'wordSpace',
  'border',
  'borderColor',
  'edges',
  'shade',
  'indent',
  'indentEnd',
  'tabs',
  'lang'
]
const NUMBER = ['numBefore', 'numForm', 'numAfter']

/** @param {any} st @param {boolean} para */
export const lookDraft = (st, para) => ({
  bold: para ? !!st.bold : st.bold !== false,
  ...Object.fromEntries(LOOK.map(k => [k, st[k] ?? null])),
  key: st.key || '',
  num: st.num || 'none',
  numReset: st.numReset || 4,
  numBefore: st.numBefore ?? '',
  numForm: st.numForm || 'heb-g',
  numAfter: st.numAfter ?? ''
})

/** @param {any} st @param {any} d @param {boolean} para */
export function writeLook(st, d, para) {
  // מודגש הוא הרגיל בכותרת ולא בפסקה: נשמר רק מה ששונה
  if (d.bold !== para) delete st.bold
  else st.bold = d.bold
  for (const k of LOOK)
    if (d[k]) st[k] = d[k]
    else delete st[k]
  if (d.key) st.key = d.key
  else delete st.key
  writeNumber(st, d)
  if (para && d.num !== 'none') st.numReset = d.numReset
}
export function writeNumber(st, d) {
  if (d.num !== 'none' || st.num) st.num = d.num
  for (const k of NUMBER)
    if (d.num === 'custom' && d[k]) st[k] = d[k]
    else delete st[k]
}

/** @param {any} d @param {() => void} paint */
const setter = (d, paint) => k => v => {
  d[k] = v || (k === 'bold' ? false : null)
  paint()
}
/** @param {any} d @param {() => void} paint */
export function emphasisFields(d, paint) {
  const set = setter(d, paint)
  return checksLine([
    ...row('מודגש', chk(d.bold, set('bold'))),
    ...row('נטוי', chk(d.italic, set('italic'))),
    ...row('קו תחתון', chk(d.underline, set('underline')))
  ])
}
/** @param {any} d @param {() => void} paint */
export function letterFields(d, paint) {
  const set = setter(d, paint)
  const color = el('input', { type: 'color', value: d.color || '#000000', 'aria-label': 'צבע הטקסט' }),
    own = el('input', { type: 'checkbox', checked: d.color ? true : null })
  color.addEventListener('input', () => {
    own.checked = true
    set('color')(color.value)
  })
  own.addEventListener('change', () => set('color')(own.checked ? color.value : null))
  return [
    ...row('צבע', el('div', { class: 'style-color' }, color, el('label', {}, own, ' צבע משלו'))),
    ...row('ריווח אותיות (אלפיות)', num(d.track, set('track'), 5, ...TRACK)),
    ...row('רווח בין מילים (%)', wordSpaceField(d.wordSpace, set('wordSpace')))
  ]
}

/** קיצור מקשים שמחיל את הסגנון, נשמר בחיבור. בשדה ריק מוצג הקיצור הקבוע של הסגנון, אם יש
 * @param {any} d @param {string} id */
export function keyField(d, id) {
  const fixed = commands.get(/^h[1-4]$/.test(id) ? id : 'style_' + id)?.key
  const field = el('input', {
    type: 'text',
    class: 'keyin',
    readonly: true,
    value: keyName(d.key),
    placeholder: keyName(fixed || ''),
    'aria-label': 'קיצור מקשים'
  })
  const warning = el('span', { class: 'hint', role: 'status' })
  recordKey(field, k => {
    warning.textContent = k ? keyWarning(k, 'style:' + id) : ''
    if (warning.textContent) return
    d.key = k
    field.value = keyName(k)
  })
  return row('קיצור מקשים', el('div', {}, field, warning))
}

/** תחנות טאב ושפה. פסקה שיש לה תחנות משלה – הן קודמות @param {any} d @param {() => void} paint */
export const tabsFields = (d, paint) => tabsSection(d, new Proxy(d, { set: (t, k, v) => ((t[k] = v), paint(), true) }))
/** @param {any} d */
export const languageField = d =>
  row(
    'שפה',
    sel(STYLE_LANGS, d.lang || '', v => (d.lang = v || null))
  )

/** @param {any} d @param {() => void} paint */
export const indentFields = (d, paint) =>
  [
    ['הזחה מההתחלה (em)', 'indent'],
    ['הזחה מהסוף (em)', 'indentEnd']
  ].flatMap(([label, k]) =>
    row(
      label,
      num(
        d[k],
        v => {
          d[k] = v
          paint()
        },
        0.5,
        0,
        40
      )
    )
  )

/** @param {any} d @param {() => void} paint @param {boolean} para */
export function frameFields(d, paint, para) {
  const draft = new Proxy(d, {
    set(target, k, v) {
      target[k] = v
      paint()
      return true
    }
  })
  return [
    ...(para
      ? []
      : row(
          'צורת הכותרת',
          lookField(
            () => headLooks(headInk(d)),
            d.deco,
            v => (draft.deco = v),
            'צורת הכותרת'
          )
        )),
    ...frameSection(d, draft)
  ]
}

/** מספור של כותרת, ובהתאמה אישית גם מה שלפני המספר, צורתו ומה שאחריו
 * @param {any} d @param {() => void} paint */
export function headingNumberFields(d, paint) {
  const set = k => v => {
    d[k] = v
    show()
    paint()
  }
  const formats = Object.entries(HEADING_FORMATS)
    .filter(([k]) => k !== 'hier' || k === d.num)
    .map(([k, f]) => [k, f.name])
  if (!formats.some(([k]) => k === d.num)) formats.push([d.num, d.num])
  const typed = (k, name, attrs) => {
    const field = txt(d[k], set(k), { maxlength: 40, ...attrs })
    field.addEventListener('input', () => set(k)(field.value))
    return row(name, field)
  }
  const own = [
    ...typed('numBefore', 'לפני המספר', { placeholder: 'למשל: סימן' }),
    ...row(
      'צורת המספר',
      sel(
        Object.entries(NUMBER_FORMS).map(([k, f]) => [k, f.name]),
        d.numForm,
        set('numForm')
      )
    ),
    ...typed('numAfter', 'אחרי המספר', { placeholder: 'למשל: נקודה או נקודתיים' })
  ]
  const show = () => own.forEach(x => (x.hidden = d.num !== 'custom'))
  show()
  return [...row('מספור', sel(formats, d.num, set('num'))), ...own]
}

/** @param {any} d @param {() => void} paint */
export const paraNumberFields = (d, paint) => [
  ...row(
    'מספור',
    sel(
      Object.entries(PARA_NUM_FORMATS).map(([k, f]) => [k, f.name]),
      d.num,
      v => {
        d.num = v
        paint()
      }
    )
  ),
  ...row(
    'מתחיל מחדש',
    sel(
      [
        ['4', 'אחרי כל כותרת'],
        ['1', 'אחרי כותרת רמה 1 בלבד'],
        ['2', 'אחרי כותרת רמה 1–2'],
        ['3', 'אחרי כותרת רמה 1–3']
      ],
      String(d.numReset),
      v => (d.numReset = +v)
    )
  )
]
