// A paragraph anchor must keep its meaning on both sides of a non-text node.
const { schema } = await import('ky/src/doc/schema.js')
const { search } = await import('ky/src/ui/shell/findMatches.js')
const N = schema.nodes
const text = s => schema.text(s)
const para = (...children) => N.paragraph.create(null, children)
const note = id => N.note.create({ id }, text('(ז) הערה'))
const doc = N.doc.create(null, [
  para(text('(א) פתיחה')),
  para(text('באמצע (ב)')),
  N.column_break.create(),
  para(text('(ג) פִּסְקָה')),
  para(text('לפני'), note('n1'), text('(ד) סיום')),
  para(text('קודם'), N.hard_break.create(), text('(ה) סוף')),
  para(note('n2'), text('(ו) ^$')),
  para(text('מילה'), note('n3'))
])
const find = (q, notes = false) => search(doc, q, { regex: true, notes })
const matches = q => find(q).map(h => h.match)
const anchor = '^[(][א-ת][)]'
return {
  starts: matches(anchor),
  ends: matches('לפני$|קודם$|מילה$|סיום$|סוף$'),
  notes: find(anchor, true)
    .filter(h => h.nid)
    .map(h => h.nid),
  alternate: matches('^(?:[(]ד[)])|סיום'),
  literal: matches('\\^\\$'),
  set: matches('[^א-ת][\\^$][$]'),
  ordinary: matches('[(]ד[)]'),
  noCrossing: matches('לפני.*סיום'),
  named: matches('(?<$section>סיום)\\k<$section>?'),
  invalid: matches('[')
}
