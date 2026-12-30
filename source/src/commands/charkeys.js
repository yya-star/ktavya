// עיצובי תווים של Word בצעד אחד: קו תחתון כפול, אותיות רישיות קטנות ואותיות גדולות. לחיצה נוספת מבטלת
import { schema } from '../doc/schema.js'
import { V, def } from './registry.js'
import { firstMarks, spansOf } from './textrange.js'

function toggle(type, attrs) {
  const view = V(),
    { state } = view,
    { selection, tr } = state,
    mark = type.create(attrs)
  if (selection.empty) {
    const on = mark.isInSet(state.storedMarks || selection.$from.marks())
    view.dispatch(on ? tr.removeStoredMark(type) : tr.addStoredMark(mark))
    return true
  }
  const spans = spansOf(selection)
  let all = true
  for (const [from, to] of spans)
    state.doc.nodesBetween(from, to, node => {
      if (node.isText && !mark.isInSet(node.marks)) all = false
      return all
    })
  for (const [from, to] of spans) all ? tr.removeMark(from, to, type) : tr.addMark(from, to, mark)
  view.dispatch(tr)
  return true
}

const { underline, caps } = schema.marks
const defToggle = (id, name, type, attrs, options) =>
  def(id, name, 'תווים', () => toggle(type, attrs), {
    ...options,
    active: state => type.create(attrs).isInSet(firstMarks(state))
  })

defToggle(
  'underline_double',
  'קו תחתון כפול',
  underline,
  { kind: 'double' },
  { key: 'Mod-Shift-d', icon: '<u style="text-decoration-style:double">ק</u>' }
)
defToggle(
  'caps_small',
  'אותיות רישיות קטנות (באנגלית)',
  caps,
  { kind: 'small' },
  {
    key: 'Mod-Shift-k',
    icon: '<span style="font-variant:small-caps">Aa</span>',
    desc: 'האותיות הקטנות מוצגות כאותיות גדולות בגובה נמוך. הטקסט עצמו לא משתנה'
  }
)
defToggle(
  'caps_all',
  'אותיות רישיות בלבד (באנגלית)',
  caps,
  { kind: 'all' },
  { key: 'Mod-Shift-a', icon: 'AA', desc: 'כל האותיות מוצגות כאותיות גדולות. הטקסט עצמו לא משתנה' }
)
