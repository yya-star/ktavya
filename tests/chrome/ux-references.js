// בחירת יעד, סינון ושמירה. סימנייה וכותרת חולקות מזהה, אבל רק שורה אחת צריכה להיות מסומנת.
const { app } = await import('ky/src/ctx.js')
const { schema } = await import('ky/src/doc/schema.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { addTab, makeTab } = await import('ky/src/io/fileops.js')
const { NodeSelection, TextSelection } = await import('prosemirror-state')
const { xrefDialog, linkDialog } = await import('ky/src/ui/dialogs/refs.js')
const { headersDialog } = await import('ky/src/ui/dialogs/headers.js')
const { BracketsDialog } = await import('ky/src/ui/styles/brackets.js')
const meta = newDocMeta('הפניות')
meta.settings.bookmarks = [{ id: 'mark', target: 'b', name: 'סימנייה' }]
const N = schema.nodes
const doc = N.doc.create(null, [
  N.paragraph.create({ id: 'p' }, [
    N.xref.create({ to: 'a' }),
    schema.text('טקסט'),
    N.note.create({ id: 'n', sys: meta.systems[0].id }, schema.text('ביאור לדוגמה (א)'))
  ]),
  N.heading.create({ id: 'a' }, schema.text('ראשון')),
  N.heading.create({ id: 'b' }, schema.text('שֵׁנִי'))
])
addTab(makeTab(doc, meta))
const v = app.view
const select = sel => v.dispatch(v.state.tr.setSelection(sel))
const dlg = () => [...document.querySelectorAll('.dlg')].at(-1)
const q = selector => dlg().querySelector(selector)
const close = () => q('.dlg-x').click()
const set = (selector, value, type = 'change') => {
  const field = q(selector)
  field.value = value
  field.dispatchEvent(new Event(type))
}
const search = value => set('input[type=search]', value, 'input')
const key = value => q('.ref-list').dispatchEvent(new KeyboardEvent('keydown', { key: value }))
const aligned = id => {
  const row = q('.ref-row.cur')
  return (
    row?.dataset.id === id &&
    row.id === q('.ref-list').getAttribute('aria-activedescendant') &&
    row.getAttribute('aria-selected') === 'true' &&
    dlg().querySelectorAll('.ref-row[aria-selected=true]').length === 1 &&
    dlg().querySelectorAll('.ref-row.cur').length === 1
  )
}
const out = {}
const prior = app.prefs.uxReferences
app.prefs.uxReferences = true
select(NodeSelection.create(v.state.doc, 1))
xrefDialog()
out.initial = aligned('a')
key('ArrowDown')
out.arrow = aligned('b') && q('[data-id=a]').getAttribute('aria-selected') === 'false'
search('ראשון')
out.hidden = !q('.ref-row.cur') && q('[role=status]').textContent.includes('מוסתר בסינון')
search('שני')
out.vowels = aligned('b')
search('')
out.filtered = aligned('b')
key('Enter')
await Promise.resolve()
out.saved = v.state.doc.nodeAt(1).attrs.to
select(TextSelection.create(v.state.doc, 2, 6))
linkDialog()
const kind = 'select[aria-label="סוג היעד"]'
set('select', 'in')
out.needsTarget = q('.dlg-foot .pri').disabled
set('select', 'url')
out.url = !q('.dlg-foot .pri').disabled
set('select', 'in')
set(kind, 'note')
q('.ref-row').click()
set(kind, '')
out.note = aligned('n')
q('.dlg-foot .pri').click()
await Promise.resolve()
out.link = v.state.doc.nodeAt(2).marks.find(m => m.type.name === 'link')?.attrs.to
headersDialog()
const diff = q('.hfz-opts input')
diff.click()
const even = q('.hfz-block[data-kind=even] input')
even.focus()
set('.hfz-tools select', '{עמוד}')
out.even = q('.hfz-prev .hfz').textContent === 'ח' && q('.hfz-tools .hint').textContent.includes('בעמוד זוגי')
diff.click()
set('.hfz-tools select', '{שם}')
out.visibleField = q('.hfz-block[data-kind=odd] input').value === '{שם}' && even.value === '{עמוד}'
close()
BracketsDialog.open()
const typing = () =>
  [...q('select[aria-label="עיצוב בזמן ההקלדה"]').options].map(x => x.value).join('/') === '/open/close'
out.scope = typing() && dlg().textContent.includes('חל על ההקלדה') && dlg().textContent.includes('ההגדרות נשמרות מיד')
q('.br-kind-panel input[type=checkbox]').click()
q('.dlg-foot .pri').click()
await Promise.resolve()
out.failedApply = !!document.querySelector('.dlg .brackets-dlg')
close()
app.prefs.uxReferences = false
xrefDialog()
out.legacyRefs = !q(kind) && !q('.ref-row[aria-selected]')
close()
headersDialog()
out.legacyHeaders = q('.hfz-tools .hint').textContent === 'השדה נכנס לאזור שהסמן היה בו.'
close()
BracketsDialog.open()
out.legacyBrackets = typing() && dlg().textContent.includes('חל גם עליה')
close()
app.prefs.uxReferences = prior
return out
