import { swatches } from '../../swatches.js'
// Presentation only. All document mutations use the same commands as keyboard
// and command-palette actions, and are applied once per selection.
import { el } from '../../../util.js'
import { docState } from '../../../ctx/doc.js'
import { userPrefs } from '../../../ctx/prefs.js'
import { commands, runCommand } from '../../../commands.js'
import {
  measures,
  measureValues,
  changeMeasures,
  chooseShading,
  shadingColor
} from '../../../commands/paragraphMetrics.js'
import { effNum } from '../../../word/wordlists.js'
import { menu } from '../../dom.js'
import { MORE_COLORS, pickColor } from '../../dialogs/pickcolor.js'

const keepSelection = e => e.preventDefault()
const icon = body =>
  '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.55">' +
  body +
  '</svg>'
const accent = 'var(--om-ink)'
const listLines = '<path d="M4 5h12M4 12h12M4 19h12"/>'
const icons = {
  bullet: icon(
    listLines +
      '<g stroke="none" fill="' +
      accent +
      '"><circle cx="20.5" cy="5" r="1.65"/><circle cx="20.5" cy="12" r="1.65"/><circle cx="20.5" cy="19" r="1.65"/></g>'
  ),
  number: icon(
    listLines +
      '<path stroke="' +
      accent +
      '" stroke-width="1.25" d="M19 4l1.6-1v4m-1.8 3.8c1.7-1.9 4 .1 2.2 1.6l-2 1.7h3m-3 3.5c2-1.3 4 1 1.2 1.5 2.8.1 2 2.7-1.3 1.7"/>'
  ),
  levels: icon(
    '<path d="M3 5h13M3 12h9M3 19h5"/><path stroke="' +
      accent +
      '" d="M19 4l1.5-1v4M16 10l-1 4m1-4 1 4m-1.6-1h1.2M12 17v4m-1.3 0h2.6"/>'
  ),
  shade: icon(
    '<path d="m4 12 8-8 7 7-8 8a1.5 1.5 0 0 1-2 0l-5-5a1.5 1.5 0 0 1 0-2ZM7 2l6 6M5 12h13"/><path fill="' +
      accent +
      '" stroke="none" d="M20 13q-4.4 6 0 6 4.4 0 0-6Z"/>'
  ),
  indent: icon('<path d="M2 4h20M2 9h11M2 15h11M2 20h20"/><path stroke="' + accent + '" d="M22 12h-6m3-3-3 3 3 3"/>'),
  indentEnd: icon(
    '<path d="M2 4h20M11 9h11M11 15h11M2 20h20"/><path stroke="' + accent + '" d="M2 12h6m-3-3 3 3-3 3"/>'
  ),
  spaceBefore: icon(
    '<path d="M2 11h12M2 16h12M2 21h12"/><path stroke="' + accent + '" d="M19 4v10m-3-7 3-3 3 3M2 3h12"/>'
  ),
  spaceAfter: icon(
    '<path d="M2 3h12M2 8h12M2 13h12"/><path stroke="' + accent + '" d="M19 10v10m-3-3 3 3 3-3M2 21h12"/>'
  )
}
const hidden = id => userPrefs.prefs.ribbon?.hidden?.includes(id) || !commands.has(id)
const command = (id, label, key) =>
  hidden(id) ? null : { label: label || commands.get(id).name, commandId: id, key, run: () => runCommand(id) }
const bulletMenu = () => [
  command('list_bullet', '•   תבליטים  ·  הפעלה או ביטול'),
  '-',
  command('list_sink', '◦   הורדת הפריט רמה'),
  command('list_lift', '•   העלאת הפריט רמה')
]
const numberMenu = () => [
  command('list_num', '1.  2.  3.     מספרים'),
  command('list_heb', 'א.  ב.  ג.     אותיות עבריות'),
  command('list_hebg', 'א׳  ב׳  ג׳     אותיות עם גרש'),
  command('list_heb_paren', 'א)  ב)  ג)     אותיות עם סוגר'),
  command('list_alpha', 'a.  b.  c.     אותיות לטיניות'),
  '-',
  command('list_restart')
]
const hierarchy = () => [
  { label: 'בחירת סוג הרשימה', cls: 'mhead' },
  command('list_num', '1.   רשימה ממוספרת'),
  command('list_heb', 'א.   מספור עברי'),
  command('list_bullet', '•   רשימת תבליטים'),
  '-',
  command('list_sink', 'הורדת רמה ברשימה', 'Tab'),
  command('list_lift', 'העלאת רמה ברשימה', 'Shift+Tab'),
  command('list_restart')
]
function shadeMenu(refresh) {
  const shade = color => {
    chooseShading(color)
    refresh()
  }
  return [
    command('para_shade_clear', 'ללא הצללה'),
    '-',
    ...swatches.map(([color, label]) => ({ color, label, swatch: true, run: () => shade(color) })),
    '-',
    { label: MORE_COLORS, run: () => pickColor(MORE_COLORS, shadingColor(), shade) }
  ]
}

export function paragraphActions() {
  const group = el('div', { class: 'om-actions', role: 'group', 'aria-label': 'רשימות והצללה' })
  function split(key, title, cmd, items, choice) {
    if (cmd && hidden(cmd)) return
    const wrap = el('span', { class: 'om-split', 'data-action-kind': key })
    const show = () => {
      const choices = items(() => updateParagraphControls()).filter(Boolean)
      if (choices.length) menu(wrap, choices)
    }
    const primary = el('button', {
      type: 'button',
      title,
      'aria-label': title,
      'data-cmd': cmd,
      html: icons[key],
      onmousedown: keepSelection,
      onclick: cmd ? () => runCommand(cmd) : show,
      onkeydown: e => {
        if (e.key === 'ArrowDown') {
          e.preventDefault()
          show()
        }
      }
    })
    const more = el(
      'button',
      {
        type: 'button',
        class: 'om-more',
        title: choice,
        'aria-label': choice,
        'aria-haspopup': 'menu',
        onmousedown: keepSelection,
        onclick: show
      },
      '▾'
    )
    if (cmd) wrap.append(primary, more)
    else {
      primary.setAttribute('aria-haspopup', 'menu')
      primary.classList.add('om-hierarchy')
      primary.append(el('span', {}, '▾'))
      wrap.append(primary)
    }
    group.append(wrap)
  }
  split('bullet', 'תבליטים', 'list_bullet', bulletMenu, 'רמות של תבליטים')
  split('number', 'מספור', 'list_num', numberMenu, 'בחירת סוג המספור')
  split('levels', 'רשימה מדורגת', null, hierarchy)
  split('shade', 'הצללה', 'para_shade', shadeMenu, 'בחירת צבע להצללה')
  return group
}
function measurement(key, index, unit) {
  const spec = measures[key]
  const input = el('input', {
    type: 'number',
    dir: 'ltr',
    class: 'om-value',
    'data-measure': key,
    min: spec.min,
    max: spec.max,
    step: 'any',
    'aria-label': spec.label + ' ב' + unit,
    title: spec.label + ' (' + unit + ')',
    inputmode: 'decimal'
  })
  const field = el('span', { class: 'om-field' }, input, el('span', { class: 'om-unit', 'aria-hidden': 'true' }, unit))
  let pending = null
  function start() {
    if (!docState.view) return
    const { doc, selection } = docState.view.state
    pending = { view: docState.view, doc, selection }
  }
  function apply() {
    if (!pending) return
    const { view, doc, selection } = pending
    pending = null
    const valid = view === docState.view && view.state.doc === doc && view.state.selection.eq(selection)
    if (valid && input.value !== '' && input.validity.valid)
      changeMeasures({ [key]: Math.round(input.valueAsNumber * 100) / 100 })
    refreshInput(input, measureValues()[key], true)
  }
  input.addEventListener('focus', () => input.select())
  input.addEventListener('input', () => {
    if (!pending) start()
  })
  input.addEventListener('change', apply)
  input.addEventListener('blur', apply)
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      if (e.key === 'Escape') pending = null
      else apply()
      docState.view?.focus()
      updateParagraphControls()
    }
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault()
      bump(e.key === 'ArrowUp' ? 1 : -1)
    }
  })
  function bump(dir) {
    const value = input.value === '' ? 0 : input.valueAsNumber
    const next = Math.round((value + dir * spec.step) * 100) / 100
    if (!Number.isFinite(next) || next < spec.min || next > spec.max) return
    start()
    input.value = String(next)
    apply()
  }
  const steps = el('span', { class: 'om-steps' })
  for (const direction of [1, -1]) {
    const label = (direction === 1 ? 'הגדלת ' : 'הקטנת ') + spec.label
    steps.append(
      el(
        'button',
        {
          type: 'button',
          title: label,
          'aria-label': label,
          tabindex: '-1',
          onmousedown: keepSelection,
          onclick: () => bump(direction)
        },
        direction === 1 ? '⌃' : '⌄'
      )
    )
  }
  field.append(steps)
  return el(
    'label',
    { class: 'om-line' },
    el('span', { class: 'om-symbol', html: icons[key] }),
    el('span', { class: 'om-label' }, index === 0 ? 'לפני' : 'אחרי'),
    field
  )
}
export function measureGroup() {
  const group = el('div', { class: 'om-measures', role: 'group', 'aria-label': 'כניסות ומרווחים' })
  const pair = (title, a, b, unit) =>
    el(
      'div',
      { class: 'om-pair' },
      el('span', { class: 'om-heading' }, title),
      measurement(a, 0, unit),
      measurement(b, 1, unit)
    )
  group.append(pair('כניסה', 'indent', 'indentEnd', 'ס״מ'), pair('מרווח', 'spaceBefore', 'spaceAfter', 'נק׳'))
  return group
}
function refreshInput(input, value, force = false) {
  input.disabled = value === undefined
  for (const btn of input.parentElement.querySelectorAll('button')) btn.disabled = input.disabled
  if (!force && document.activeElement === input) return
  input.value = value == null ? '' : String(value)
  input.placeholder = value === null ? '—' : ''
}
function listState() {
  const f = docState.view.state.selection.$from
  let number = false,
    bullet = false,
    level = 0,
    shade = null
  for (let d = f.depth; d > 0; d--) {
    const n = f.node(d)
    if (n.isTextblock) {
      shade = n.attrs.shade
      if (docState.meta.word) {
        const list = effNum(n)
        if (list) {
          level = list.ilvl + 1
          bullet = list.lv[list.ilvl]?.fmt === 'bullet'
          number = !bullet
        }
      }
    }
    if (['bullet_list', 'ordered_list'].includes(n.type.name)) {
      if (!level) {
        bullet = n.type.name === 'bullet_list'
        number = !bullet
      }
      level++
    }
  }
  return { bullet, number, levels: level > 1, shade }
}
export function updateParagraphControls() {
  if (!docState.view || !docState.meta) return
  const inputBox = document.querySelector('.ribbon .om-measures')
  if (inputBox) refreshMeasures(inputBox)
  const actions = document.querySelectorAll('.ribbon .om-actions span.om-split')
  if (!actions.length) return
  const state = listState()
  const disabled = !!docState.activeInner || !docState.view.editable || !!docState.meta.leaflet
  for (const wrap of actions) {
    if (!(wrap instanceof HTMLElement)) continue
    const name = wrap.dataset.actionKind
    const button = wrap.firstElementChild
    button.setAttribute('aria-pressed', String(!!state[name]))
    if (name === 'shade') wrap.style.setProperty('--om-fill', shadingColor())
    for (const b of wrap.querySelectorAll('button')) b.disabled = disabled
  }
}

export function refreshMeasures(inputBox) {
  if (inputBox) {
    const values = measureValues()
    for (const input of inputBox.querySelectorAll('input')) refreshInput(input, values[input.dataset.measure])
  }
}
