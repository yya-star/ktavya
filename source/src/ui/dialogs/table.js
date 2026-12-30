import { el } from '../../util.js'
import { dialog } from '../dom.js'
import { swatches } from '../swatches.js'
import { sel } from './controls.js'

function dimension(label, max) {
  const input = el('input', {
    type: 'number',
    dir: 'ltr',
    min: 1,
    max,
    value: 3,
    step: 1,
    required: true,
    'aria-label': label
  })
  return { input, field: el('label', {}, label, input) }
}

// The same action handles grid clicks, arrow keys and custom dimensions.
export function chooseTable(create) {
  const columns = dimension('עמודות', 63),
    rows = dimension('שורות', 100)
  const header = el('input', { type: 'checkbox' })
  // כמו ב־Word: איך הטבלה קובעת את רוחב העמודות
  const fit = sel(
    [
      ['window', 'כל רוחב הדף'],
      ['contents', 'לפי התוכן'],
      ['fixed', 'רוחב קבוע לעמודה']
    ],
    'window',
    kind => (width.closest('label').hidden = kind !== 'fixed')
  )
  const width = el('input', { type: 'number', dir: 'ltr', min: 0.5, max: 50, step: 0.5, value: 3, required: true })
  const widthChoice = () => (fit.value === 'fixed' ? width.valueAsNumber : fit.value)
  let typed = null
  const title = el('output', { 'aria-live': 'polite' })
  const grid = el('div', { class: 'ot-grid', role: 'group', 'aria-label': 'בחירת גודל הטבלה בעזרת מקשי החצים' })
  const body = el(
    'div',
    { class: 'ot-picker' },
    title,
    grid,
    el('div', { class: 'ot-dimensions' }, columns.field, rows.field),
    el(
      'div',
      { class: 'ot-dimensions ot-fit' },
      el('label', {}, 'רוחב הטבלה', fit),
      el('label', { hidden: true }, 'רוחב עמודה בס״מ', width)
    ),
    el('label', { class: 'ot-check' }, header, 'שורת כותרת ראשונה')
  )
  function markGrid(x, y, temporary = false) {
    if (temporary) typed ??= [columns.input.value, rows.input.value]
    else typed = null
    columns.input.value = String(x)
    rows.input.value = String(y)
    preview()
  }
  function preview() {
    const x = columns.input.valueAsNumber,
      y = rows.input.valueAsNumber
    const valid = Number.isInteger(x) && Number.isInteger(y) && x > 0 && y > 0 && x <= 63 && y <= 100
    title.textContent = valid ? 'עמודות ' + x + '  ×  שורות ' + y : 'יש לבחור בין 1 ל־63 עמודות ובין 1 ל־100 שורות'
    for (const button of grid.children) {
      const c = Number(button.dataset.col),
        r = Number(button.dataset.row)
      button.classList.toggle('ot-on', valid && c <= x && r <= y)
      button.tabIndex = c === (valid ? Math.min(x, 10) : 1) && r === (valid ? Math.min(y, 8) : 1) ? 0 : -1
    }
  }
  function submit() {
    for (const { input } of [columns, rows]) if (!input.reportValidity()) return false
    return add(columns.input.valueAsNumber, rows.input.valueAsNumber)
  }
  function add(x, y) {
    if (fit.value === 'fixed' && !width.reportValidity()) return false
    return create(x, y, header.checked, widthChoice())
  }
  for (const { input } of [columns, rows]) {
    input.addEventListener('input', () => {
      typed = null
      preview()
    })
    input.addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        e.preventDefault()
        if (submit()) modal.close()
      }
    })
  }
  for (let y = 1; y <= 8; y++)
    for (let x = 1; x <= 10; x++) {
      const label = 'עמודות ' + x + ' × שורות ' + y
      grid.append(
        el('button', {
          type: 'button',
          'data-col': x,
          'data-row': y,
          'aria-label': label,
          onpointerenter: () => markGrid(x, y, true),
          onfocus: () => markGrid(x, y),
          onkeydown: e => {
            const adjust = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[e.key]
            if (!adjust) return
            e.preventDefault()
            const c = x + adjust[0],
              r = y + adjust[1]
            grid.querySelector('[data-col="' + c + '"][data-row="' + r + '"]')?.focus()
          },
          onclick: () => {
            if (add(x, y)) modal.close()
          }
        })
      )
    }

  const restore = () => {
    if (!typed) return
    ;[columns.input.value, rows.input.value] = typed
    typed = null
    preview()
  }
  grid.addEventListener('pointerleave', restore)
  for (const { input } of [columns, rows]) input.addEventListener('focus', restore)

  preview()
  const modal = dialog({
    title: 'הוספת טבלה',
    size: 'ot-dialog',
    body,
    focus: columns.input,
    buttons: [{ label: 'הוספה', cls: 'pri', click: submit }, { label: 'ביטול' }]
  })
}
export function chooseCellColor(fill, selected) {
  const palette = el('div', { class: 'ot-palette' })
  function pick(value) {
    if (fill(value)) modal.close()
  }
  for (const [color, label] of swatches) {
    palette.append(
      el('button', {
        class: 'ot-color',
        type: 'button',
        'aria-label': label,
        title: label,
        'aria-pressed': String(selected?.toLowerCase() === color),
        style: { backgroundColor: color },
        onclick: () => pick(color)
      })
    )
  }
  const custom = el('input', {
    type: 'color',
    'aria-label': 'צבע מותאם אישית',
    value: /^#[a-f0-9]{6}$/i.test(selected) ? selected : '#dceaf7'
  })
  const body = el(
    'div',
    { class: 'ot-picker' },
    palette,
    el('label', { class: 'ot-custom' }, 'צבע מותאם אישית', custom)
  )
  custom.addEventListener('input', () => {
    for (const btn of palette.children) btn.setAttribute('aria-pressed', 'false')
  })
  const modal = dialog({
    title: 'הצללת תאים',
    body,
    size: 'ot-dialog',
    focus: palette.firstElementChild,
    buttons: [
      { label: 'החלת צבע', cls: 'pri', click: () => fill(custom.value) },
      { label: 'ללא הצללה', click: () => fill(null) },
      { label: 'ביטול' }
    ]
  })
}
