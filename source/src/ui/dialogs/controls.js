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
    { style: { display: 'inline-flex', gap: '5px', alignItems: 'center' } },
    el('input', { type: 'checkbox', checked: val ? true : null, onchange: e => on(e.target.checked) }),
    label || ''
  )
export const scope = k =>
  el('span', { class: 'scope ' + (k === 'doc' ? 'doc' : 'me') }, k === 'doc' ? 'נשמר בחיבור' : 'העדפה אישית')
// התווית מקושרת לשדה (aria-labelledby) – קורא מסך יודע לאיזה שדה היא שייכת. בלי שינוי בהתנהגות הלחיצה
let rowSeq = 0
export const row = (label, ctrl, sc) => {
  const id = 'ky-row-' + ++rowSeq,
    l = el('label', { class: 'l', id }, label, sc ? scope(sc) : null)
  const target = ctrl?.matches?.('input,select,textarea,button') ? ctrl : ctrl?.querySelector?.('input,select,textarea')
  if (target && !target.hasAttribute('aria-labelledby') && !target.hasAttribute('aria-label'))
    target.setAttribute('aria-labelledby', id)
  return [l, ctrl]
}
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
