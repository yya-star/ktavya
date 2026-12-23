// דיבור המתחיל: אותן אפשרויות בכל המקומות (בלי, מילה אחת, שתיים, שלוש, עד הנקודה), "המילה הראשונה" ברצועה ובתפריט
const { app } = await import('ky/src/ctx.js')
const { schema } = await import('ky/src/doc/schema.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { TextSelection } = await import('prosemirror-state')
const F = await import('ky/src/io/fileops.js')
const { runCommand } = await import('ky/src/commands.js')
const wait = ms => new Promise(r => setTimeout(r, ms))
const o = {}
const N = schema.nodes
F.addTab(
  F.makeTab(
    N.doc.create(null, [N.paragraph.create({ id: 'p' }, schema.text('ועיקר הדברים כך הוא בלי נקודה'))]),
    newDocMeta('ד')
  )
)
await wait(500)
const v = app.view
v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, 3)))
runCommand('lead_first')
await wait(200)
o.first = [app.view.state.doc.child(0).attrs.lead, app.view.state.doc.child(0).attrs.leadEnd]
o.bold = app.view.dom.querySelector('p .lead, p [data-lead], p b, p strong')?.textContent?.trim() || ''
runCommand('lead_off')
await wait(100)
o.off = app.view.state.doc.child(0).attrs.lead
// הגדרות המדורים: ארבע האפשרויות
runCommand('notes_form')
await wait(400)
const dlg = [...document.querySelectorAll('.dlg')].at(-1)
o.formChoices = [...dlg.querySelectorAll('input[type=radio][name^="ld-"]')].slice(0, 5).map(r => r.value)
const one = dlg.querySelector('input[type=radio][name^="ld-"][value="1"]')
one?.click()
await wait(100)
const sid = one?.name.slice(3)
const sec = app.meta.layout.sections.find(s => s.id === sid || s.systems?.includes(sid))
o.saved = sec ? [sec.lead, sec.leadN] : null
dlg.querySelector('.dlg-x').click()
// תפריט הלחיצה הימנית
o.ribbonMenu = (await import('ky/src/ui/shell/ribbon/tabs.js')).RIBBON.flatMap(t => t.groups)
  .find(g => g.id === 't_lead')
  ?.items[0].items.slice(0, 5)
return o
