// קטלוג הדוגמאות (תשע דוגמאות עימוד לפתיחה מהירה ולבדיקות)
import { newDocMeta, templateLayout } from './model.js'
import { schema } from './schema.js'
import { newId, el } from '../util.js'
import { makeTab, addTab } from '../io/fileops.js'
import { dialog } from '../ui/dom.js'
import { services } from '../ctx/services.js'

export const catalog = [
  ['writing', 'מחברת כתיבה', 'חמש פסקאות ועשרה ביאורים לתרגול כתיבה, הזחה וחזרה לסמן.'],
  ['mb-right', 'משנה ברורה · ימין ארוך', 'מדור ביאור ארוך ומדור הרחבות קצר.'],
  ['mb-left', 'משנה ברורה · שמאל ארוך', 'אותו מבנה כשהפירוש השמאלי ממשיך מתחת לימני.'],
  ['mb-fixed', 'משנה ברורה · טורים קבועים', 'טקסט זהה לדוגמת ימין ארוך להשוואת מספר העמודים.'],
  ['gemara', 'דף גמרא', 'שני פירושים פותחים בארבע שורות מעל גוף החיבור.'],
  ['sa', 'שולחן ערוך', 'גוף מרכזי, שני פירושים, כותרת צד וציונים.'],
  ['columns', 'ספר בשלושה טורים', 'חמישים יחידות עם כותרות וציונים.'],
  ['parallel', 'מקור ונוסח מקביל', 'שתי עמודות מסונכרנות לפי פסקת המקור.'],
  ['large', 'חיבור ארוך', 'מאה וחמישים פסקאות, שלוש מאות ביאורים ומזהי בדיקה ייחודיים.']
]
const vocabulary = [
  'המחבר',
  'כותב',
  'במחברת',
  'קטע',
  'לדוגמה',
  'ובשוליים',
  'מצרף',
  'הערה',
  'קצרה',
  'המבהירה',
  'את',
  'סדר',
  'הדברים',
  'בשעת',
  'העריכה'
]
function words(count, id) {
  return Array.from(
    { length: count },
    (_, i) => vocabulary[i % vocabulary.length] + (i % 11 === 10 ? '־' + id + '־' + i : '')
  ).join(' ')
}
export function example(kind) {
  const name = catalog.find(e => e[0] === kind)?.[1] || 'מחברת'
  const meta = newDocMeta(name),
    tpl =
      { gemara: 'gemara', sa: 'sa', columns: 'regular', writing: 'regular', large: 'regular', parallel: 'parallel' }[
        kind
      ] || 'mb'
  meta.layout = templateLayout(tpl, meta.systems)
  const L = meta.layout
  L.body.expand = kind !== 'mb-fixed'
  L.body.columns = kind === 'columns' ? 3 : 1
  if (kind.startsWith('mb'))
    Object.assign(L.page, { w: 148, h: 210, size: 'A5', inner: 14, outer: 13, top: 13, bottom: 13 })
  const head = label =>
    schema.nodes.heading.create({ id: newId(), level: 2, deco: 'lines', numbered: false }, schema.text(label))
  const note = (sys, txt) => schema.nodes.note.create({ id: newId('n'), sys }, schema.text(txt))
  const parts = [],
    count = kind === 'large' ? 150 : kind === 'columns' ? 50 : kind === 'writing' ? 5 : kind === 'parallel' ? 8 : 1
  const title = kind.startsWith('mb') ? 'שתי מערכות ביאור' : name
  parts.push(head(title))
  for (let i = 1; i <= count; i++) {
    if (i > 1 && i % 15 === 1) parts.push(head('יחידת כתיבה ' + i))
    const units = [
      schema.text(
        'פסקה ' +
          i +
          ' ' +
          words(
            kind === 'gemara'
              ? 100
              : kind === 'writing'
                ? 84
                : kind === 'mb-right' || kind === 'mb-fixed' || kind === 'mb-left'
                  ? 35
                  : 50,
            'ג' + i
          )
      )
    ]
    const a = kind.startsWith('mb')
      ? kind === 'mb-left'
        ? 18
        : 180
      : kind === 'gemara'
        ? 165
        : kind === 'sa'
          ? 84
          : 15
    const b = kind.startsWith('mb')
      ? kind === 'mb-left'
        ? 180
        : 18
      : kind === 'gemara'
        ? 185
        : kind === 'sa'
          ? 56
          : 11
    units.push(
      note('s1', words(a, 'א' + i)),
      schema.text(' ובהמשך הפסקה נרשם פרט נוסף.'),
      note('s2', words(b, 'ב' + i))
    )
    if (['sa', 'gemara'].includes(kind)) units.push(note('s3', 'ציון ' + i + ' לעיון נוסף.'), note('s6', 'כותרת צד'))
    parts.push(
      schema.nodes.paragraph.create(
        { id: newId(), indent2: kind === 'writing', lastCenter: kind === 'writing', lead: kind === 'writing' ? 2 : 0 },
        units
      )
    )
  }
  return { meta, doc: schema.nodes.doc.create(null, parts) }
}
export function openExamples() {
  dialog({
    title: 'חיבורים לדוגמה',
    body: (host, close) => {
      host.classList.add('example-grid')
      for (const [id, name, detail] of catalog) {
        const b = el(
          'button',
          {
            class: 'example-card',
            onclick: () => {
              const e = example(id)
              close()
              addTab(makeTab(e.doc, e.meta))
              services.ui.setView(id === 'writing' ? 'write' : 'split')
              services.pv.fitWidth()
            }
          },
          el('strong', {}, name),
          el('span', {}, detail)
        )
        host.append(b)
      }
    },
    buttons: [{ label: 'סגירה' }]
  })
}
