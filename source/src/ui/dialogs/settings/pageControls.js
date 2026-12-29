// Both settings panels edit the same document draft, including the cancel/restore flow.
import { el } from '../../../util.js'
import { pageSizes } from '../../../doc/model.js'
import { MARGIN_PRESETS, sel } from '../controls.js'
import { editPageSize } from '../pageSize.js'

export function pageSizePicker(meta, changed, redraw) {
  const page = meta.layout.page
  const options = Object.keys(pageSizes(page)).map(k => [k, k])
  options.push(['…', 'גודל מותאם אישית…'])
  const picker = sel(options, page.size, v => {
    if (v === '…') {
      picker.value = page.size
      editPageSize(meta, () => {
        changed()
        redraw()
      })
      return
    }
    const [w, h] = pageSizes(page)[v]
    Object.assign(page, { size: v, w, h })
    changed()
  })
  return picker
}
export function marginButtons(page, changed, redraw) {
  return el(
    'div',
    { style: { display: 'flex', gap: '4px', flexWrap: 'wrap' } },
    ...MARGIN_PRESETS.map(([name, m]) =>
      el(
        'button',
        {
          class: 'btn sm',
          title: `עליון ${m.top} · תחתון ${m.bottom} · פנימי ${m.inner} · חיצוני ${m.outer} מ״מ`,
          onclick: () => {
            Object.assign(page, m)
            changed()
            redraw()
          }
        },
        name
      )
    )
  )
}
