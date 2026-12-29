import { docState } from '../../ctx/doc.js'
import { PAGE_SIZES } from '../../doc/model.js'
import { pageSizeLimit } from '../../word/wordmode/pageSize.js'
import { el } from '../../util.js'
import { row, sel, box, hint, stop } from './actionForm.js'

export function editPageSize(m, changed) {
  if (m.leaflet) return stop('בעלון יש להשתמש בגודל עמוד בלשונית עלון.')
  const limit = pageSizeLimit(m.word)
  if (limit) return stop(limit)
  const p = m.layout.page
  return pageSizeDialog(p, !!m.word, (a, b) => {
    if (docState.meta !== m || docState.meta.layout.page !== p) return false
    if (
      a < 40 ||
      b < 40 ||
      a <= (p.inner || 0) + (p.outer || 0) + (p.gutter || 0) + 10 ||
      b <= (p.top || 0) + (p.bottom || 0) + 10
    )
      return stop('העמוד קטן מדי ביחס לשוליים.')
    if (a === p.w && b === p.h) return true
    const size =
      Object.entries(PAGE_SIZES).find(([, dims]) => dims[0] === a && dims[1] === b)?.[0] || a + '×' + b + ' מ״מ'
    if (m.word && [a, b].some(value => value < 70 || value > 600))
      return stop('במצב Word המידות הנתמכות הן 70 עד 600 מ״מ.')
    Object.assign(p, { w: a, h: b, size })
    if (m.word) m.word.resizePage = true
    changed()
    return true
  })
}
function pageSizeDialog(p, word, apply) {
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
