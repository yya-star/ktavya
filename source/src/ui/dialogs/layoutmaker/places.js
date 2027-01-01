// נושא "מי עומד איפה" ביוצר התבניות: צורת הדף בציור, ולכל מקום בדף – איזה מפרש עומד בו (doc/notegroups.js)
import { el } from '../../../util.js'
import { outOf, placeAt, setShape, slotsOf } from '../../../doc/notegroups.js'
import { sel } from '../controls.js'
import { templateFigure, unnamed } from '../../shell/pageshapes.js'
import { SECTION_PLACES } from '../settings/sectiongroups.js'
import { choice, question } from './parts.js'
import { placeMap } from './placemap.js'

const shapePic = id => templateFigure(id, unnamed).outerHTML
const SHAPES = [
  ['gemara', 'דף גמרא', shapePic('gemara')],
  ['sa', 'שולחן ערוך', shapePic('sa')],
  ['mb', 'משנה ברורה', shapePic('mb')],
  ['regular', 'הערות בתחתית', shapePic('regular')]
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
      done(k => setShape(L, k, s => s.systems?.length > 0 && ctx.asks(s))),
      'places'
    )
  )
  if (L.template === 'parallel')
    return [shapes, el('p', { class: 'hint' }, 'בטקסט מקביל ההערה הראשונה עומדת מול הטקסט, והשאר מתחתיו.')]
  const sections = L.sections.filter(s => s.systems?.length && ctx.asks(s)),
    slots = slotsOf(L).filter(x => !x.section || ctx.asks(x.section))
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
      done(id => placeAt(L, slot, sections.find(x => x.id === id) || null))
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
    question('המקום של כל סוג הערות', placeMap(ctx, sections)),
    el(
      'details',
      { class: 'pm-list', open: ctx.listOpen, ontoggle: e => (ctx.listOpen = e.target.open) },
      el('summary', {}, 'בחירה מרשימה'),
      el(
        'p',
        { class: 'hint' },
        'כל מפרש עומד במקום אחד. כשבוחרים מפרש למקום תפוס, השניים מתחלפים, והעיצוב של כל אחד נשאר שלו.'
      ),
      ...Object.keys(AREAS).map(area),
      off.length ? el('p', { class: 'hint' }, 'לא מודפסים: ' + off.join(', ')) : null
    )
  ]
}
