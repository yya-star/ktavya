import { el } from '../../util.js'
import { row, sel, box, hint } from './actionForm.js'
export function pageSizeDialog(p, word, apply) {
  const input = n => el('input', { type: 'number', min: word ? 70 : 40, max: word ? 600 : 1500, step: 'any', value: n })
  const w = input(p.w),
    h = input(p.h),
    sample = el('div', { class: 'page-size-preview' })
  const orient = sel(
    [
      ['portrait', 'לאורך'],
      ['landscape', 'לרוחב']
    ],
    p.w > p.h ? 'landscape' : 'portrait',
    () => {
      if (+w.value > +h.value !== (orient.value === 'landscape')) [w.value, h.value] = [h.value, w.value]
      draw()
    }
  )
  function draw() {
    const a = +w.value,
      b = +h.value
    if (!a || !b) return
    orient.value = a > b ? 'landscape' : 'portrait'
    const scale = 118 / Math.max(a, b)
    sample.style.width = a * scale + 'px'
    sample.style.height = b * scale + 'px'
  }
  w.oninput = h.oninput = draw
  draw()
  box(
    'כיוון ומידות העמוד',
    el(
      'div',
      {},
      hint('המידות במ״מ. השינוי חל על הגדרת העמוד של החיבור כולו.'),
      el('div', { class: 'frm' }, ...row('כיוון', orient), ...row('רוחב', w), ...row('גובה', h)),
      sample
    ),
    'החלה על החיבור',
    () => {
      if (!w.reportValidity() || !h.reportValidity()) return false
      return apply(+w.value, +h.value)
    }
  )
}
