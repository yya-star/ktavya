// טורים לטקסט הראשי בכל תבנית: במשנה ברורה רואים אותם, בגמרא ובשולחן ערוך הם רק נשמרים בחיבור
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')
const { layoutDocument } = await import('ky/src/layout/choose.js')
const { columnsDialog } = await import('ky/src/ui/dialogs/columns.js')
const { setParaCols } = await import('ky/src/commands/paracols.js')
const { switchTemplate } = await import('ky/src/doc/model.js')
const wait = (ms = 250) => new Promise(r => setTimeout(r, ms))
const copy = x => JSON.parse(JSON.stringify(x))
const pages = async (change = () => {}) => {
  const meta = copy(app.meta)
  change(meta)
  const [measure, host] = [0, 1].map(() => {
    const e = document.createElement('div')
    e.style.cssText = 'position:absolute;left:-9999px;top:0'
    document.body.append(e)
    return e
  })
  const r = await layoutDocument(app.view.state.doc, meta, measure, host)
  // המאפיין שנשמר בפסקה מופיע גם ב־HTML של העמוד, ואינו משנה את המראה
  for (const page of r.pages) for (const e of page.querySelectorAll('p[data-cols]')) e.removeAttribute('data-cols')
  const html = r.pages.map(p => p.innerHTML).join('|')
  measure.remove()
  host.remove()
  return html + (r.fallback || '')
}
const noteCols = () => app.meta.layout.sections.map(s => s.columns || 1).join()
const text = 'שורה של טקסט ראשי לבדיקת הטורים בעימוד. '.repeat(14)
const out = {}
for (const template of ['mb', 'gemara', 'sa']) {
  await F.newDoc(template)
  const { state } = app.view
  const p = state.schema.nodes.paragraph
  app.view.dispatch(
    state.tr.insert(
      0,
      [1, 2, 3].map(i => p.create({ id: template + i }, state.schema.text(text)))
    )
  )
  await wait()
  const o = (out[template] = {})
  const printed = m => Object.assign(m.settings, { printLayout: true, plPaginate: 'template' })
  const before = [await pages(), await pages(printed)]
  const notes = noteCols()
  columnsDialog('doc')
  await wait()
  const dialog = document.querySelector('.cols-dlg').closest('.dlg')
  o.open = [...dialog.querySelectorAll('.cols-level')].every(b => !b.disabled)
  o.hint = !!dialog.querySelector('.cols-kept')
  dialog.querySelector('.cols-preset[data-n="2"]').click()
  dialog.querySelector('.dlg-foot .pri').click()
  await wait()
  o.saved = app.meta.layout.body.columns
  o.notesKept = noteCols() === notes
  o.changed = (await pages()) !== before[0]
  o.changedPrint = (await pages(printed)) !== before[1]
  // פסקה עם מספר טורים משלה
  const doc = await pages()
  app.view.dispatch(
    app.view.state.tr.setSelection(app.view.state.selection.constructor.near(app.view.state.doc.resolve(2)))
  )
  o.para = setParaCols(3) && app.view.state.doc.firstChild.attrs.cols
  o.paraChanged = (await pages()) !== doc
  // המעבר לעימוד בסיסי ולתבנית "רגיל" מציג את מה שנשמר
  const basic = m => Object.assign(m.settings, { printLayout: true, plPaginate: 'basic' })
  const single = m => {
    basic(m)
    m.layout.body.columns = 1
  }
  o.basic = (await pages(basic)) !== (await pages(single))
  const next = copy(app.meta)
  switchTemplate(next, 'regular')
  o.regular = next.layout.body.columns
}
out.errors = app.errors.length
return out
