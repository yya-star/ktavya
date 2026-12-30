// @ts-check
// חלון "גודל תצוגה" כמו ב־Word: אחוז מוכן או חופשי, והתאמה לרוחב העמוד, לרוחב הטקסט, לעמוד שלם או לכמה עמודים
import { docState } from '../../ctx/doc.js'
import { userPrefs } from '../../ctx/prefs.js'
import { services } from '../../ctx/services.js'
import { el } from '../../util.js'
import { box, hint, stop } from '../dialogs/actionForm.js'
import { sel } from '../dialogs/controls.js'
import { ZOOM_MAX, ZOOM_MIN, ZOOM_PRESETS, percent } from './zoomscale.js'

const MANY = [
  ['2x1', 'שני עמודים'],
  ['3x1', 'שלושה עמודים'],
  ['2x2', 'שתי שורות של שניים'],
  ['3x2', 'שתי שורות של שלושה'],
  ['4x2', 'שתי שורות של ארבעה'],
  ['6x3', 'שלוש שורות של שישה']
]

const zoomNow = () =>
  userPrefs.prefs.view === 'pages'
    ? services.pv.state.zoom
    : Number(services.pageWrite?.paper.style.zoom) || userPrefs.prefs.zoom || 1

export function zoomDialog() {
  const meta = docState.meta
  if (!meta) return false
  const now = Math.round(zoomNow() * 100),
    fit = userPrefs.prefs.view === 'pages' ? '' : userPrefs.prefs.zoomFit,
    paged = !meta.leaflet,
    preset = ZOOM_PRESETS.some(z => Math.round(z * 100) === now)
  let choice = fit || (preset ? String(now) : 'free'),
    many = '2x1'
  const field = el('input', {
    type: 'number',
    class: 'zd-free',
    min: ZOOM_MIN * 100,
    max: ZOOM_MAX * 100,
    step: 5,
    value: now,
    'aria-label': 'אחוז הגודל'
  })
  const option = (value, label, extra = null) =>
    el(
      'label',
      { class: 'zd-row' },
      el('input', {
        type: 'radio',
        name: 'zoom',
        value,
        checked: choice === value ? true : null,
        onchange: () => {
          choice = value
          if (/^\d+$/.test(value)) field.value = value
        }
      }),
      el('span', {}, label),
      extra
    )
  const pick = value => {
    choice = value
    const radio = body.querySelector(`input[value="${value}"]`)
    if (radio instanceof HTMLInputElement) radio.checked = true
  }
  field.oninput = () => pick('free')
  const grid = sel(MANY, many, v => {
    many = v
    pick('many')
  })
  grid.setAttribute('aria-label', 'כמה עמודים')
  const body = el(
    'div',
    { class: 'zd' },
    el(
      'div',
      { class: 'zd-cols' },
      el(
        'fieldset',
        {},
        el('legend', {}, 'אחוז'),
        ...ZOOM_PRESETS.map(z => option(String(Math.round(z * 100)), percent(z))),
        option('free', 'אחר:', el('span', { class: 'zd-pct' }, field, '%'))
      ),
      el(
        'fieldset',
        {},
        el('legend', {}, 'התאמה לחלון'),
        option('width', 'רוחב העמוד'),
        ...(paged ? [option('text', 'רוחב הטקסט'), option('page', 'עמוד שלם')] : []),
        ...(paged && !meta.word ? [option('many', 'כמה עמודים:', grid)] : [])
      )
    ),
    hint('הגודל כאן הוא רק התצוגה על המסך, ולא משנה את ההדפסה.')
  )
  const apply = () => {
    const z = +field.value / 100
    if (choice === 'many') {
      const [cols, rows] = many.split('x').map(Number)
      services.ui.manyPages(cols, rows)
    } else if (['width', 'text', 'page'].includes(choice)) services.ui.zoomFit(choice)
    else if (!(z >= ZOOM_MIN && z <= ZOOM_MAX))
      return stop(`הגודל צריך להיות בין ${percent(ZOOM_MIN)} ל־${percent(ZOOM_MAX)}`)
    else services.ui.zoomTo(z)
  }
  const d = box('גודל התצוגה', body, 'אישור', apply)
  body.addEventListener('keydown', e => {
    if (e.key !== 'Enter') return
    e.preventDefault()
    if (apply() !== false) d.close(true)
  })
  return true
}
