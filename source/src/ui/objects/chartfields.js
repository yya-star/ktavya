// @ts-check
// השדות של תרשים: סוג, כותרת וטבלת הנתונים (שורה לכל קטגוריה, עמודה לכל סדרה). אפשר להדביק טבלה מ־Excel.
import { el } from '../../util.js'
import { MAX_POINTS, MAX_SERIES } from '../../objects/model.js'
import { chk, row } from '../dialogs/controls.js'
import { cards, cmFields, fontFields, line } from './parts.js'

const icon = body =>
  `<svg viewBox="0 0 40 30" width="40" height="30" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`
const TYPES = [
  [
    'bar',
    'עמודות',
    icon('<path d="M4 27h32"/><path stroke-width="5" stroke-linecap="butt" d="M10 26V14M20 26V5M30 26V18"/>')
  ],
  ['line', 'קווים', icon('<path d="M4 27h32M6 20l9-9 8 6 11-12"/>')],
  ['pie', 'עוגה', icon('<circle cx="20" cy="15" r="12"/><path d="M20 15V3M20 15l10 7"/>')]
]
const parse = v => {
  const clean = String(v)
    .replace(/[\s,₪$%\u200e\u200f]/g, '')
    .replace('−', '-')
  return clean !== '' && Number.isFinite(+clean) ? +clean : null
}

/** טבלת הנתונים @param {any} s @param {() => void} changed */
function dataGrid(s, changed) {
  const box = el('div', { class: 'chart-data' })
  const cell = (value, label, on, more = {}) => {
    const input = el('input', { type: 'text', value: value ?? '', 'aria-label': label, ...more })
    input.addEventListener('input', () => {
      on(input.value)
      changed()
    })
    return el('td', {}, input)
  }
  const small = (label, title, run, disabled) =>
    el(
      'button',
      {
        type: 'button',
        class: 'btn',
        title,
        'aria-label': title,
        disabled,
        onclick: () => (run(), build(), changed())
      },
      label
    )
  function build() {
    const head = el(
      'tr',
      {},
      el('th', {}, 'קטגוריה'),
      ...s.series.map((r, k) =>
        cell(r.name, 'שם הסדרה ' + (k + 1), v => (r.name = v), { placeholder: 'סדרה ' + (k + 1), 'data-at': '-1,' + k })
      )
    )
    const rows = s.labels.map((name, i) =>
      el(
        'tr',
        {},
        cell(name, 'קטגוריה ' + (i + 1), v => (s.labels[i] = v), { 'data-at': i + ',-1' }),
        ...s.series.map((r, k) =>
          cell(r.values[i], `ערך, שורה ${i + 1} סדרה ${k + 1}`, v => (r.values[i] = parse(v)), {
            dir: 'ltr',
            inputmode: 'decimal',
            'data-at': i + ',' + k
          })
        )
      )
    )
    box.replaceChildren(
      el('table', {}, el('thead', {}, head), el('tbody', {}, ...rows)),
      el(
        'div',
        { class: 'pic-line' },
        small(
          'שורה +',
          'הוספת שורה',
          () => {
            s.labels.push('')
            for (const r of s.series) r.values.push(null)
          },
          s.labels.length >= MAX_POINTS
        ),
        small(
          'שורה −',
          'מחיקת השורה האחרונה',
          () => {
            s.labels.pop()
            for (const r of s.series) r.values.pop()
          },
          s.labels.length < 2
        ),
        small(
          'סדרה +',
          'הוספת סדרה',
          () => s.series.push({ name: '', values: s.labels.map(() => null) }),
          s.series.length >= MAX_SERIES
        ),
        small('סדרה −', 'מחיקת הסדרה האחרונה', () => s.series.pop(), s.series.length < 2)
      )
    )
  }
  // הדבקת טבלה: ממלאת מהתא הנוכחי ומרחיבה את הטבלה לפי הצורך
  box.addEventListener('paste', e => {
    const text = e.clipboardData.getData('text/plain').replace(/\r?\n$/, '')
    const target = /** @type {HTMLElement} */ (e.target)
    if (!/[\t\n]/.test(text) || !target.dataset.at) return
    e.preventDefault()
    const [row0, col0] = target.dataset.at.split(',').map(Number)
    text.split(/\r?\n/).forEach((lineText, y) =>
      lineText.split('\t').forEach((value, x) => {
        const [i, k] = [row0 + y, col0 + x]
        if (i >= MAX_POINTS || k >= MAX_SERIES) return
        while (s.labels.length <= i) {
          s.labels.push('')
          for (const r of s.series) r.values.push(null)
        }
        while (s.series.length <= k) s.series.push({ name: '', values: s.labels.map(() => null) })
        if (i < 0 && k >= 0) s.series[k].name = value.trim()
        else if (k < 0 && i >= 0) s.labels[i] = value.trim()
        else if (i >= 0) s.series[k].values[i] = parse(value)
      })
    )
    build()
    changed()
  })
  build()
  return box
}

/** @param {any} s @param {() => void} changed */
export function chartFields(s, changed) {
  const title = el('input', { type: 'text', value: s.title, 'aria-label': 'כותרת התרשים' })
  title.addEventListener('input', () => {
    s.title = title.value
    changed()
  })
  const flag = (key, label) =>
    chk(
      s[key],
      on => {
        s[key] = on
        changed()
      },
      label
    )
  const size = cmFields(s, changed)
  return {
    body: el(
      'div',
      { class: 'frm' },
      ...row(
        'סוג',
        cards('סוג התרשים', /** @type {any} */ (TYPES), s.chart, id => {
          s.chart = id
          changed()
        })
      ),
      ...row('כותרת', title),
      el('div', { class: 'pic-wide' }, dataGrid(s, changed)),
      ...row('הצגה', line(flag('values', 'ערכים'), flag('legend', 'מקרא'), flag('gray', 'גווני אפור (לדפוס)'))),
      ...row('גובה', size.h),
      ...row('רוחב', size.w),
      ...row('גופן וגודל', fontFields(s, changed, 40))
    ),
    focus: title,
    note: made => {
      if (made.chart !== 'pie') return ''
      if (!made.series[0].values.some(v => v > 0)) return 'בתרשים עוגה צריך לפחות ערך חיובי אחד.'
      return made.series.length > 1 ? 'תרשים עוגה מציג את הסדרה הראשונה בלבד.' : ''
    }
  }
}
