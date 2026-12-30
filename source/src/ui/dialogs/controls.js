// פקדים משותפים לחלונות: בורר, מספר, טקסט, תיבת סימון, שורה, טווחי שוליים
import { userPrefs } from '../../ctx/prefs.js'
import { el } from '../../util.js'
import { fontSelect } from '../../doc/fonts.js'

// דיאלוגים: הגדרות, פסקה, גופן, גרסאות, טיוטות, ספירה, עזרה

export const sel = (opts, val, on) => {
  if (opts === 'font-opt' || opts === 'font-req')
    return fontSelect(
      { empty: opts === 'font-opt' ? '(ברירת מחדל)' : null, current: val == null ? '' : String(val) },
      on
    )
  const s = el('select', {})
  for (const [k, n] of opts) s.append(el('option', { value: k }, n))
  s.value = val == null ? '' : String(val)
  s.addEventListener('change', () => on(s.value))
  return s
}
export const num = (val, on, step = 0.5, min = 0, max = 999) => {
  const i = el('input', { type: 'number', value: val ?? '', step, min, max })
  i.addEventListener('change', () => on(i.value === '' ? null : +i.value))
  return i
}
export const txt = (val, on, attrs = {}) => {
  const i = el('input', { type: 'text', value: val || '', ...attrs })
  i.addEventListener('change', () => on(i.value))
  return i
}
export const chk = (val, on, label) =>
  el(
    'label',
    { class: 'chk-line', style: { display: 'inline-flex', gap: '5px', alignItems: 'center' } },
    el('input', { type: 'checkbox', checked: val ? true : null, onchange: e => on(e.target.checked) }),
    label ? el('span', {}, label) : ''
  )
export const formsTidy = () => userPrefs.prefs?.visualForms !== false
let fieldSeq = 0
const fieldId = field => (field.id ||= 'ky-field-' + ++fieldSeq)
/** תוויות ופקדים זה אחר זה ברשת צפופה: כל תווית מקושרת לפקד שאחריה, ותיבות הסימון נאספות לשורה אחת, תיבה ואחריה הטקסט */
export function linkGrid(grid) {
  const checks = el('div', { class: 'chk-set' })
  for (const label of [...grid.querySelectorAll(':scope > label')]) {
    const field = label.nextElementSibling
    if (!field?.matches('input,select')) continue
    label.htmlFor = fieldId(field)
    if (formsTidy() && field.type === 'checkbox') checks.append(el('div', { class: 'chk-row' }, label, field))
  }
  if (checks.children.length) grid.append(checks)
  return grid
}
/** טבלה: תיבת סימון בלי טקסט מקבלת את שם העמודה, ולחיצה בכל התא מסמנת */
export function linkCells(table) {
  const heads = [...table.querySelectorAll('th')].map(h => h.textContent.trim())
  for (const box of table.querySelectorAll('td > input[type=checkbox]:only-child')) {
    const cell = box.parentElement
    if (!box.hasAttribute('aria-label')) box.setAttribute('aria-label', heads[cell.cellIndex] || '')
    cell.classList.add('chk-cell')
    cell.addEventListener('click', e => e.target === cell && box.click())
  }
  return table
}
export const scope = k =>
  el('span', { class: 'scope ' + (k === 'doc' ? 'doc' : 'me') }, k === 'doc' ? 'נשמר בחיבור' : 'העדפה אישית')
// תווית שיש בה רק תיבת סימון וטקסט (גם כשחלון בנה אותה בעצמו)
function asCheckLine(node) {
  if (!node?.matches?.('label')) return false
  if (node.classList.contains('chk-line')) return true
  if (node.children.length !== 1 || node.firstElementChild.type !== 'checkbox') return false
  for (const t of [...node.childNodes]) if (t.nodeType === 3) t.replaceWith(el('span', {}, t.data.trim()))
  node.classList.add('chk-line')
  return true
}
// התווית מקושרת לשדה (aria-labelledby) – קורא מסך יודע לאיזה שדה היא שייכת. בלי שינוי בהתנהגות הלחיצה
let rowSeq = 0
export const row = (label, ctrl, sc) => {
  const id = 'ky-row-' + ++rowSeq,
    l = el('label', { class: 'l', id }, label, sc ? scope(sc) : null)
  const target = ctrl?.matches?.('input,select,textarea,button') ? ctrl : ctrl?.querySelector?.('input,select,textarea')
  // גם הפקדים הנוספים שבאותה שורה, אלא אם יש להם שם משלהם
  const others = ctrl === target ? [] : [...(ctrl?.querySelectorAll?.('input,select,textarea') || [])]
  for (const field of [target, ...others.filter(n => !n.closest('label'))])
    if (field && !field.hasAttribute('aria-labelledby') && !field.hasAttribute('aria-label'))
      field.setAttribute('aria-labelledby', id)
  // תיבת סימון: שורה אחת – התיבה, שם ההגדרה וההסבר – וכולה לחיצה
  if (formsTidy() && asCheckLine(ctrl)) {
    l.htmlFor = fieldId(target)
    return [el('div', { class: 'chk-row' }, l, ctrl)]
  }
  return [l, ctrl]
}
/** שורה שבה תיבה מפעילה ומכבה, והבורר שלידה קובע איך. הבורר הוא הערך; התיבה רק משקפת ומשנה אותו.
 * @param {string} label @param {HTMLElement} ctrl פקד שיש בו בורר
 * @param {{on: string, off: string, isOn: (value: string) => boolean}} how */
export function checkRow(label, ctrl, { on, off, isOn }) {
  const select = /** @type {HTMLSelectElement} */ (ctrl.matches('select') ? ctrl : ctrl.querySelector('select'))
  const explicit = v => v !== '' && v !== off
  let last = explicit(select.value) ? select.value : on
  const box = el('input', { type: 'checkbox', checked: isOn(select.value) ? true : null })
  box.addEventListener('change', () => {
    select.value = box.checked ? last : off
    select.dispatchEvent(new Event('change', { bubbles: true }))
  })
  select.addEventListener('change', () => {
    box.checked = isOn(select.value)
    if (explicit(select.value)) last = select.value
  })
  if (!select.hasAttribute('aria-label')) select.setAttribute('aria-label', label)
  return [el('label', { class: 'l check-l' }, box, el('span', {}, label)), ctrl]
}
/** כמה תיבות סימון קצרות בשורה אחת
 * @param {Node[]} rows */
export const checksLine = rows => el('div', { class: 'checks-line' }, ...rows)
/** @type {Array<[string, {top:number, bottom:number, inner:number, outer:number, mirror?:boolean}]>} */
export const MARGIN_PRESETS = [
  ['צרים', { top: 12, bottom: 12, inner: 14, outer: 12 }],
  ['רגילים', { top: 20, bottom: 20, inner: 22, outer: 18 }],
  ['רחבים', { top: 25, bottom: 28, inner: 28, outer: 25 }],
  ['ספר קודש', { top: 18, bottom: 26, inner: 20, outer: 30 }],
  ['כמו Word', { top: 25.4, bottom: 25.4, inner: 25.4, outer: 25.4 }]
]
// רשימות הגופנים בקבוצות (מוטמעים / עבריים / כל השפות) – src/fonts.js
export const fontOpts = 'font-opt',
  fontOptsReq = 'font-req'

export function recordKey(inp, onKey) {
  const accessible = userPrefs.prefs?.uxNotes !== false
  let previous = inp.value
  function start() {
    if (!inp.classList.contains('rec')) previous = inp.value
    inp.classList.add('rec')
    if (accessible) inp.dataset.recording = 'true'
    inp.value = 'הקש צירוף…'
  }
  function finish() {
    if (!inp.classList.contains('rec')) return
    inp.classList.remove('rec')
    if (accessible) {
      delete inp.dataset.recording
      inp.value = previous
    }
  }
  if (accessible) inp.title = 'לחיצה או Enter להקלטה · Esc לביטול · Delete להסרת הקיצור'
  inp.addEventListener('click', start)
  inp.addEventListener('blur', finish)
  inp.addEventListener('keydown', e => {
    if (!inp.classList.contains('rec')) {
      if (accessible && !e.repeat && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault()
        e.stopPropagation()
        start()
      }
      return
    }
    if (accessible && e.key === 'Tab') {
      finish()
      return
    }
    e.preventDefault()
    e.stopPropagation()
    if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) return
    if (accessible && (e.isComposing || e.repeat || ['Process', 'Dead', 'Unidentified', 'AltGraph'].includes(e.key)))
      return
    finish()
    if (e.key === 'Delete' || e.key === 'Backspace') {
      onKey('')
      return
    }
    if (e.key === 'Escape') return
    let k =
      e.key.length === 1
        ? e.code.startsWith('Digit')
          ? e.code.slice(5)
          : e.code.startsWith('Key')
            ? e.code.slice(3).toLowerCase()
            : e.key
        : e.key
    if (k === ' ') k = 'Space'
    const mods = (e.ctrlKey || e.metaKey ? 'Mod-' : '') + (e.altKey ? 'Alt-' : '') + (e.shiftKey ? 'Shift-' : '')
    onKey(mods + k)
  })
}
