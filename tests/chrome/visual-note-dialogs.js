// חלוניות הניהול משפיעות על המעטפת בלבד ואפשר להשוות מול המראה הקודם ללא סגירת החלון.
const { app } = await import('ky/src/ctx.js')
const { services } = await import('ky/src/ctx/services.js')
const { schema } = await import('ky/src/doc/schema.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { addTab, makeTab } = await import('ky/src/io/fileops.js')
const { NodeSelection } = await import('prosemirror-state')
const { xrefDialog } = await import('ky/src/ui/dialogs/refs.js')
const assert = (value, message) => {
  if (!value) throw new Error(message)
}
const meta = newDocMeta('בדיקת חלוניות ביאורים')
const N = schema.nodes
const doc = N.doc.create(null, [
  N.paragraph.create({}, [N.xref.create({ to: 'a' }), schema.text('טקסט')]),
  N.heading.create({ id: 'a' }, schema.text('כותרת ראשונה')),
  N.heading.create({ id: 'b' }, schema.text('כותרת שנייה'))
])
addTab(makeTab(doc, meta))
const prior = { ...app.prefs }
const apply = value => {
  app.prefs.visualNoteDialogs = value
  services.applyTheme()
}
try {
  app.prefs.uxReferences = true
  apply(true)
  const before = app.view.state.doc
  const d = app.ui.settings('systems')
  const selected = d.box.querySelector('.sys-item.cur')
  assert(selected && getComputedStyle(selected).borderInlineStartWidth === '3px', 'selected system stripe')
  apply(false)
  assert(getComputedStyle(selected).borderInlineStartWidth !== '3px', 'manager opt-out')
  apply(true)
  assert(getComputedStyle(selected).borderInlineStartWidth === '3px', 'manager restored')
  d.close()
  app.view.dispatch(app.view.state.tr.setSelection(NodeSelection.create(app.view.state.doc, 1)))
  xrefDialog()
  const ref = document.querySelector('.dlg.ref-dialog')
  const row = ref.querySelector('.ref-row.cur')
  assert(row && getComputedStyle(row).borderInlineStartWidth === '3px', 'reference selected stripe')
  apply(false)
  assert(getComputedStyle(row).borderInlineStartWidth !== '3px', 'reference opt-out')
  apply(true)
  assert(
    ref.querySelector('.ref-row.cur') === row && row.getAttribute('aria-selected') === 'true',
    'selection persists'
  )
  ref.querySelector('.dlg-x').click()
  assert(app.view.state.doc.eq(before), 'document not modified')
  return { ok: true }
} finally {
  Object.assign(app.prefs, prior)
  services.applyTheme()
}
