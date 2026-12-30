// @ts-check
// חלון התמונה, "גודל": גובה ורוחב בס״מ עם או בלי נעילת היחס, אחוז מרוחב הטקסט, אחוז מהמקור, סיבוב והיפוך.
import { el } from '../../util.js'
import { fitSize, naturalMm, sizeMm } from '../../doc/picturesize.js'
import { turn } from '../../editor/picturefx.js'
import { chk, row } from '../dialogs/controls.js'

const cm = mm => String(Math.round(mm * 10) / 100)
const whole = n => String(Math.round(n * 10) / 10)

/** שדה מספר שמגיב בזמן ההקלדה; ערך לא תקין לא משנה דבר */
export function field(label, unit, { min, max, step = 0.1 }, on) {
  const input = el('input', { type: 'number', class: 'inp', min, max, step, 'aria-label': label, dir: 'ltr' })
  input.addEventListener('input', () => {
    const v = input.valueAsNumber
    if (Number.isFinite(v) && v >= min && v <= max) on(v)
  })
  return { input, line: el('span', { class: 'pic-num' }, input, el('span', {}, unit)) }
}

/**
 * @param {{ a: any, room: () => { w: number, h: number }, ratio: () => number, changed: () => void }} d
 * a – המאפיינים שבעריכה; ratio – יחס התמונה אחרי חיתוך; changed – תצוגה מקדימה וריענון השדות
 */
export function sizeFields(d) {
  const { a } = d
  let locked = true
  const now = () => sizeMm(a, d.ratio(), d.room().w)
  const apply = (size, from) => {
    Object.assign(a, fitSize(size, a, d.ratio(), d.room()))
    editing = from
    d.changed()
    editing = null
  }
  let editing = null
  const resize = (key, value, from) => {
    const size = now(),
      k = value / size[key]
    apply(locked ? { w: size.w * k, h: size.h * k } : { ...size, [key]: value }, from)
  }
  const height = field('גובה בס״מ', 'ס״מ', { min: 0.1, max: 60 }, v => resize('h', v * 10, height.input))
  const width = field('רוחב בס״מ', 'ס״מ', { min: 0.1, max: 60 }, v => resize('w', v * 10, width.input))
  const share = field('אחוז מרוחב הטקסט', '%', { min: 5, max: 100, step: 0.5 }, v =>
    resize('w', sizeMm({ ...a, width: v }, d.ratio(), d.room().w).w, share.input)
  )
  const scale = field('אחוז מהגודל המקורי', '%', { min: 1, max: 1000, step: 1 }, v => {
    const natural = naturalMm(a)
    apply({ w: (natural.w * v) / 100, h: (natural.h * v) / 100 }, scale.input)
  })
  const angle = field('זווית הסיבוב', 'מעלות', { min: -360, max: 360, step: 1 }, v => {
    const size = now()
    a.rot = turn(v)
    apply(size, angle.input)
  })
  const quarter = (label, by) =>
    el(
      'button',
      {
        type: 'button',
        class: 'btn',
        onclick: () => {
          const size = now()
          a.rot = turn(a.rot + by)
          apply(size, null)
        }
      },
      label
    )
  const flip = (key, label) =>
    chk(
      a[key],
      on => {
        a[key] = on
        d.changed()
      },
      label
    )
  const lock = chk(true, on => (locked = on), 'שמירה על היחס בין הגובה לרוחב')
  const natural = el('div', { class: 'hint' })
  // אחרי ההקלדה כל השדות מציגים את הגודל בפועל, גם כשהוא קטן ממה שנכתב
  for (const f of [height, width, share, scale, angle]) f.input.addEventListener('change', () => d.changed())
  return {
    rows: [
      ...row('גובה', height.line),
      ...row('רוחב', width.line),
      ...row('נעילה', lock),
      ...row('אחוז מרוחב הטקסט', share.line),
      ...row('אחוז מהגודל המקורי', scale.line),
      ...row(
        'סיבוב',
        el('span', { class: 'pic-line' }, angle.line, quarter('90° ימינה', 90), quarter('90° שמאלה', -90))
      ),
      ...row('היפוך', el('span', { class: 'pic-line' }, flip('flipH', 'אופקי'), flip('flipV', 'אנכי'))),
      natural
    ],
    sync() {
      const size = now(),
        original = naturalMm(a)
      const put = (f, value) => {
        if (f.input !== editing) f.input.value = value
      }
      put(height, cm(size.h))
      put(width, cm(size.w))
      put(share, whole(a.width))
      put(scale, whole((size.w / original.w) * 100))
      put(angle, whole(a.rot))
      natural.textContent = `הגודל המקורי: גובה ${cm(original.h)} ורוחב ${cm(original.w)} ס״מ. תמונה גדולה מהעמוד מוקטנת לגודלו.`
    }
  }
}
