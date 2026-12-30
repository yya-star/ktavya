// @ts-check
// השדות של צורה ושל תיבת טקסט: סוג הצורה, מילוי וקו, גודל, והטקסט שבפנים.
import { el } from '../../util.js'
import { SHAPES } from '../../objects/geometry.js'
import { neededHeight } from '../../objects/drawshape.js'
import { chk, row, sel } from '../dialogs/controls.js'
import { innerTabs } from '../dialogs/innertabs.js'
import { cmFields, colorField, fontFields, line, measure } from './parts.js'
import { shapeGrid } from './gallery.js'

/** @param {any} s @param {() => void} changed */
export function shapeFields(s, changed) {
  const isText = s.kind === 'text'
  const pick = (key, options) =>
    sel(options, s[key], v => {
      s[key] = v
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
  const text = el('textarea', { rows: isText ? 6 : 3, dir: 'auto', 'aria-label': 'הטקסט' })
  text.value = s.text
  text.addEventListener('input', () => {
    s.text = text.value
    changed()
  })
  const size = cmFields(s, changed)
  const look = [
    ...row('מילוי', colorField(s, 'fill', 'צבע המילוי', changed, 'בלי מילוי', '#dceaf7')),
    ...row('צבע הקו', colorField(s, 'stroke', 'צבע הקו', changed, 'בלי קו')),
    ...row(
      'עובי וסוג הקו',
      line(
        measure(s, 'sw', 'עובי הקו', 'נק׳', { min: 0.25, max: 20, step: 0.25 }, changed),
        pick('dash', [
          ['solid', 'קו רציף'],
          ['dash', 'קו מקווקו'],
          ['dot', 'נקודות']
        ])
      )
    ),
    ...row('צל', flag('shadow', '')),
    ...row('גובה', size.h),
    ...row('רוחב', size.w),
    ...(isText ? row('גובה אוטומטי', flag('grow', 'הגובה משתנה לפי הטקסט')) : [])
  ]
  const words = [
    el('div', { class: 'pic-wide' }, text),
    ...row('גופן וגודל', fontFields(s, changed, 100)),
    ...row(
      'צבע וסגנון',
      line(colorField(s, 'color', 'צבע הטקסט', changed), flag('bold', 'מודגש'), flag('italic', 'נטוי'))
    ),
    ...row(
      'יישור',
      line(
        pick('align', [
          ['right', 'לימין'],
          ['center', 'למרכז'],
          ['left', 'לשמאל']
        ]),
        pick('valign', [
          ['top', 'למעלה'],
          ['middle', 'באמצע'],
          ['bottom', 'למטה']
        ])
      )
    ),
    ...row('שוליים פנימיים', measure(s, 'pad', 'שוליים פנימיים', 'מ״מ', { min: 0, max: 30, step: 0.5 }, changed))
  ]
  const grid = shapeGrid(id => {
    // מעבר בין קו לצורה: גודל שמתאים לצורה החדשה
    if (!!SHAPES[id].open !== !!SHAPES[s.type].open) {
      ;[s.w, s.h] = SHAPES[id].size
      const [h, w] = [size.h, size.w].map(x => x.querySelector('input'))
      h.value = String(s.h / 10)
      w.value = String(s.w / 10)
    }
    s.type = id
    for (const b of grid.querySelectorAll('.shape-pick')) b.setAttribute('aria-pressed', String(b === picked()))
    changed()
  }, s.type)
  const picked = () => grid.querySelector(`[data-object="${s.type}"]`)
  return {
    body: innerTabs(
      isText
        ? [
            ['טקסט', words],
            ['מסגרת וגודל', look]
          ]
        : [
            ['סוג הצורה', [el('div', { class: 'pic-wide' }, grid), ...look]],
            ['טקסט בפנים', words]
          ]
    ),
    focus: isText ? text : undefined,
    note: made => {
      if (SHAPES[made.type].open) return made.text ? 'בקו ובסוגר אין מקום לטקסט.' : ''
      return made.text && neededHeight(made) > made.h + 0.5 ? 'הטקסט גבוה מהצורה. הגדילו אותה או הקטינו את הגופן.' : ''
    }
  }
}
