// העיצוב של אזור אחד בכותרת: מודגש, נטוי, גודל, צבע, ותמונה קטנה כמו סמל של מוסד. הפקדים תמיד על האזור שהסמן בו
import { zoneKey, zoneLook, zonePic } from '../../doc/headers.js'
import { ImageFigure } from '../../editor/figure.js'
import { el } from '../../util.js'
import { toast } from '../dom.js'
import { num } from './controls.js'

const PIC_SIDE = 900, // פיקסלים; די לתמונה של כמה ס״מ
  PIC_HEIGHT = 12 // מ״מ

/** @param {any} Z @param {() => ['top' | 'bottom', 'odd' | 'even' | 'first', number]} at האזור הנוכחי @param {() => void} changed */
export function zoneTools(Z, at, changed) {
  const key = () => {
    const [part, kind, i] = at()
    return zoneKey(part, kind, i)
  }
  const store = (name, value) => {
    Z[name] = { ...Z[name] }
    if (value && Object.keys(value).length) Z[name][key()] = value
    else delete Z[name][key()]
    if (!Object.keys(Z[name]).length) delete Z[name]
    show()
    changed()
  }
  const setLook = change => {
    const look = { ...zoneLook(Z, key()), ...change }
    for (const k of Object.keys(look)) if (!look[k]) delete look[k]
    store('looks', look)
  }
  const toggle = (k, label, html) => {
    const button = el('button', {
      type: 'button',
      class: 'btn sm hfz-tool',
      title: label,
      'aria-label': label,
      html,
      onmousedown: e => e.preventDefault(),
      onclick: () => setLook({ [k]: !zoneLook(Z, key())?.[k] })
    })
    return button
  }
  const bold = toggle('b', 'מודגש', '<b>ב</b>'),
    italic = toggle('i', 'נטוי', '<i>נ</i>'),
    size = num(null, v => setLook({ size: v }), 0.5, 4, 72),
    color = el('input', { type: 'color', value: '#333333', title: 'צבע האזור', 'aria-label': 'צבע האזור' }),
    plain = el(
      'button',
      { type: 'button', class: 'btn sm', title: 'חזרה לעיצוב הרגיל של הכותרות', onclick: () => store('looks', null) },
      'עיצוב רגיל'
    ),
    file = el('input', { type: 'file', accept: 'image/*', hidden: true }),
    pick = el('button', { type: 'button', class: 'btn sm', onclick: () => file.click() }, 'תמונה…'),
    height = num(null, v => resize(v), 0.5, 2, 80),
    remove = el('button', { type: 'button', class: 'btn sm', onclick: () => store('pics', null) }, 'הסרת התמונה')
  size.setAttribute('aria-label', 'גודל האותיות באזור, בנקודות')
  size.placeholder = 'גודל'
  height.setAttribute('aria-label', 'גובה התמונה במ״מ')
  color.addEventListener('input', () => setLook({ color: color.value }))
  file.addEventListener('change', async () => {
    const [chosen] = file.files
    file.value = ''
    if (!chosen) return
    try {
      const got = await ImageFigure.fromFile(chosen, PIC_SIDE)
      store('pics', { src: got.src, h: PIC_HEIGHT, w: rate(got.natW / got.natH, PIC_HEIGHT) })
    } catch {
      toast('לא ניתן לקרוא את התמונה.')
    }
  })
  const rate = (ratio, h) => Math.round(ratio * h * 10) / 10
  function resize(h) {
    const pic = zonePic(Z, key())
    if (pic && h >= 2) store('pics', { ...pic, h, w: rate(pic.w / pic.h, h) })
  }
  const picSize = el('label', { class: 'hfz-pic-size' }, 'גובה ', height, ' מ״מ')
  function show() {
    const look = zoneLook(Z, key()),
      pic = zonePic(Z, key())
    for (const [button, on] of [
      [bold, look?.b],
      [italic, look?.i]
    ]) {
      button.classList.toggle('on', !!on)
      button.setAttribute('aria-pressed', String(!!on))
    }
    size.value = look?.size || ''
    color.value = look?.color || '#333333'
    plain.hidden = !look
    height.value = pic?.h || ''
    picSize.hidden = remove.hidden = !pic
  }
  return {
    el: el(
      'div',
      { class: 'hfz-cell', role: 'group', 'aria-label': 'עיצוב האזור' },
      ...[bold, italic, size, color, plain, el('span', { class: 'hfz-gap' }), pick, picSize, remove, file]
    ),
    show
  }
}
