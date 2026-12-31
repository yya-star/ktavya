// @ts-check
// חלון התמונה, "חיתוך": מסגרת עם קצוות נגררים על התמונה המלאה, או אחוזים מכל צד.
import { el } from '../../util.js'
import { CROP_RATIOS, cropToRatio, holdRatio, ratioName, ratioOf } from '../../doc/cropratio.js'
import { row, sel } from '../dialogs/controls.js'

const SIDES = [
  ['cropT', 'למעלה'],
  ['cropB', 'למטה'],
  ['cropR', 'מימין'],
  ['cropL', 'משמאל']
]
const PAIR = { cropT: 'cropB', cropB: 'cropT', cropR: 'cropL', cropL: 'cropR' }
export const NO_CROP = { cropT: 0, cropR: 0, cropB: 0, cropL: 0 }

/** @param {{ a: any, changed: () => void }} d */
export function cropFields(d) {
  const { a } = d
  const stage = el('div', { class: 'imgd-crop' })
  const rect = el('div', { class: 'crop-rect' })
  /** @type {Record<string, HTMLInputElement>} */
  const inputs = {}
  const set = (key, value) => {
    a[key] = Math.min(90 - a[PAIR[key]], Math.max(0, value))
    if (ratio) Object.assign(a, holdRatio(a, ratioOf(ratio), key === 'cropL' || key === 'cropR'))
    d.changed()
  }
  let ratio = ratioName(a)
  const ratios = sel([['', 'חופשי'], ...CROP_RATIOS], ratio, value => {
    ratio = value
    if (value) Object.assign(a, cropToRatio(a, ratioOf(value)))
    d.changed()
  })
  const shape = sel(
    [
      ['', 'מלבן'],
      ['ellipse', 'אליפסה (ביחס 1:1 – עיגול)']
    ],
    a.cut,
    value => {
      a.cut = value
      d.changed()
    }
  )
  const line = el('div', { class: 'imgd-cropn' })
  for (const [key, name] of SIDES) {
    const input = el('input', { type: 'number', class: 'inp', min: 0, max: 90, step: 0.5, style: { width: '64px' } })
    input.oninput = () => set(key, +input.value || 0)
    inputs[key] = input
    line.append(el('label', {}, name + ' ', input, '%'))
    const handle = el('span', { class: 'crop-h crop-' + key })
    handle.addEventListener('pointerdown', e => drag(e, key))
    rect.append(handle)
  }
  function drag(e, key) {
    e.preventDefault()
    const box = stage.querySelector('img').getBoundingClientRect()
    const move = ev => {
      const part = {
        cropT: (ev.clientY - box.top) / box.height,
        cropB: (box.bottom - ev.clientY) / box.height,
        cropL: (ev.clientX - box.left) / box.width,
        cropR: (box.right - ev.clientX) / box.width
      }[key]
      set(key, Math.round(part * 200) / 2)
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }
  const cancel = el(
    'button',
    {
      type: 'button',
      class: 'btn',
      onclick: () => {
        ratio = ratios.value = shape.value = a.cut = ''
        Object.assign(a, NO_CROP)
        d.changed()
      }
    },
    'ביטול החיתוך'
  )
  return {
    rows: [
      ...row('יחס קבוע', ratios),
      ...row('חיתוך לצורה', shape),
      el(
        'div',
        { class: 'pic-wide' },
        el('div', { class: 'hint' }, 'גוררים את קצוות המסגרת, או כותבים כמה אחוזים לחתוך מכל צד.'),
        stage,
        line,
        el('div', { class: 'pic-line' }, cancel)
      )
    ],
    sync() {
      if (stage.querySelector('img')?.getAttribute('src') !== a.src)
        stage.replaceChildren(el('img', { src: a.src, draggable: 'false' }), rect)
      Object.assign(rect.style, {
        top: a.cropT + '%',
        bottom: a.cropB + '%',
        right: a.cropR + '%',
        left: a.cropL + '%'
      })
      for (const [key] of SIDES) if (document.activeElement !== inputs[key]) inputs[key].value = String(a[key])
    }
  }
}
