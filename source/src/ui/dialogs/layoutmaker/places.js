// נושא "מי עומד איפה" ביוצר התבניות: צורת הדף בציור, ולכל מקום בדף – איזה מפרש עומד בו (doc/notegroups.js)
import { el } from '../../../util.js'
import { assign, outOf, setShape, slotsOf } from '../../../doc/notegroups.js'
import { sel } from '../controls.js'
import { SECTION_PLACES } from '../settings/sectiongroups.js'
import { choice, question } from './parts.js'

const page = (...boxes) =>
  '<svg viewBox="0 0 26 34" width="39" height="51" aria-hidden="true"><rect x=".5" y=".5" width="25" height="33" rx="1.5" fill="none" stroke="currentColor" opacity=".5"/>' +
  boxes
    .map(
      ([x, y, w, h, text]) =>
        `<rect x="${x}" y="${y}" width="${w}" height="${h}" ${text ? 'fill="currentColor" opacity=".55"' : 'fill="var(--acc)" opacity=".75"'}/>`
    )
    .join('') +
  '</svg>'
const SHAPES = [
  ['gemara', 'דף גמרא', page([9, 7, 8, 14, true], [3, 3, 9.5, 3], [13.5, 3, 9.5, 3], [3, 7, 5, 17], [18, 7, 5, 17])],
  ['sa', 'שולחן ערוך', page([9, 3, 8, 16, true], [3, 3, 5, 19], [18, 3, 5, 19], [3, 25, 9.5, 5], [13.5, 25, 9.5, 5])],
  ['mb', 'משנה ברורה', page([3, 3, 20, 10, true], [3, 15, 9.5, 10], [13.5, 15, 9.5, 10], [3, 27, 20, 3])],
  ['regular', 'הערות בתחתית', page([3, 3, 20, 16, true], [3, 21, 20, 4], [3, 27, 20, 3])]
]
const AREAS = {
  side: 'בצדי הטקסט',
  bottom: 'בתחתית העמוד, מלמעלה למטה',
  margin: 'בשוליים',
  end: 'בסוף החיבור'
}
const AREA_SHORT = { bottom: 'בתחתית: ', end: 'בסוף: ' }
const WHERE = { inner: 'הפנימי', outer: 'החיצוני' }
const nameOfSlot = (x, n) => {
  if (x.area === 'side') return 'בצד ' + WHERE[x.position]
  const at = x.area === 'margin' ? 'בשול ' + WHERE[x.margin] : ''
  if (!x.section) return at ? at + ', להוסיף' : 'להוסיף'
  return at ? at + (n > 1 ? ', ' + n : '') : 'מקום ' + n
}

/** @param {any} ctx */
export function places(ctx) {
  const L = ctx.meta.layout
  const done = fn => v => {
    fn(v)
    ctx.changed()
    ctx.redraw()
  }
  const shapes = question(
    'צורת הדף',
    choice(
      SHAPES,
      L.template,
      done(k => setShape(L, k)),
      'places'
    )
  )
  if (L.template === 'parallel')
    return [shapes, el('p', { class: 'hint' }, 'בטקסט מקביל ההערה הראשונה עומדת מול הטקסט, והשאר מתחתיו.')]
  const sections = L.sections.filter(s => s.systems?.length),
    slots = slotsOf(L)
  const row = (slot, n) => {
    const s = slot.section,
      name = nameOfSlot(slot, n),
      dot = el('i', { class: 'lw-dot' })
    dot.style.background = (s && ctx.colorOf(s)) || 'transparent'
    const list = sections.map(x => [
        x.id,
        ctx.nameOf(x) + (x === s ? '' : ' (עכשיו: ' + (SECTION_PLACES[x.position] || x.position) + ')')
      ]),
      none = s ? 'ללא – יעבור ל' + SECTION_PLACES[outOf(s)] : 'ללא'
    const pick = sel(
      [['', s && outOf(s) === 'hidden' ? 'ללא – לא יודפס' : none], ...list],
      s?.id || '',
      done(id => assign(L, slot, sections.find(x => x.id === id) || null))
    )
    pick.setAttribute('aria-label', slot.area === 'bottom' || slot.area === 'end' ? AREA_SHORT[slot.area] + name : name)
    return el(
      'div',
      { class: 'lw-row pl-row', 'data-slot': slot.area },
      dot,
      el('span', { class: 'lw-lbl' }, name),
      pick
    )
  }
  const area = id => {
    const count = {}
    return question(
      AREAS[id],
      ...slots
        .filter(x => x.area === id)
        .map(x => {
          const key = x.margin || id
          return row(x, (count[key] = (count[key] || 0) + 1))
        })
    )
  }
  const off = sections.filter(s => s.position === 'hidden').map(ctx.nameOf)
  return [
    shapes,
    el(
      'p',
      { class: 'hint' },
      'כל מפרש עומד במקום אחד. כשבוחרים מפרש למקום תפוס, השניים מתחלפים, והעיצוב של כל אחד נשאר שלו.'
    ),
    ...Object.keys(AREAS).map(area),
    off.length ? el('p', { class: 'hint' }, 'לא מודפסים: ' + off.join(', ')) : null
  ]
}
