// חלון הטורים: הרמות בצד, "בפסקה שבסמן", וסוגי ההערות – פריסת הדפסה ועימוד הספר במקום אחד.
// בסרגל: "טורים לפסקאות" רק כשיש טקסט מסומן
const { app } = await import('ky/src/ctx.js')
const { schema } = await import('ky/src/doc/schema.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { TextSelection } = await import('prosemirror-state')
const F = await import('ky/src/io/fileops.js')
const { columnsDialog } = await import('ky/src/ui/dialogs/columns.js')
const wait = ms => new Promise(r => setTimeout(r, ms))
const o = {}
app.ui.writeLayout?.('pages')
await wait(300)
const N = schema.nodes
const meta = newDocMeta('טורים')
meta.settings.printLayout = true
const paras = [0, 1, 2].map(i => N.paragraph.create({ id: 'p' + i }, schema.text('שורה של טקסט לבדיקה ' + i)))
F.addTab(F.makeTab(N.doc.create(null, paras), meta))
await wait(1500)
const dlg = () => [...document.querySelectorAll('.dlg')].at(-1)
const ok = () => [...dlg().querySelectorAll('.dlg-foot button')].find(b => b.textContent === 'אישור').click()

columnsDialog()
await wait(200)
o.levels = [...dlg().querySelectorAll('.cols-level')].map(b => b.dataset.level)
o.now = /בפסקה שבסמן: 1 טור/.test(dlg().querySelector('.cols-now').textContent)
// סוגי הערות
dlg().querySelector('[data-level="notes"]').click()
const rows = [...dlg().querySelectorAll('.notecols-tbl tbody tr')]
o.kinds = rows.length === app.meta.systems.filter(s => s.role !== 'end' && s.role !== 'side').length
o.textHidden = dlg().querySelector('.cols-text').hidden
const ext = app.meta.systems.find(s => s.role === 'ext')
const row = dlg().querySelector(`tr[data-sys="${ext.id}"]`)
const [printSel, bookSel] = row.querySelectorAll('select')
const bookBefore = +bookSel.value
printSel.value = '2'
printSel.dispatchEvent(new Event('change'))
bookSel.value = '3'
bookSel.dispatchEvent(new Event('change'))
o.sameShown = !row.querySelector('button').hidden
ok()
await wait(300)
const sec = app.meta.layout.sections.find(s => s.position === 'bottom' && s.systems.includes(ext.id))
o.saved = { print: ext.pwCols, book: sec.columns, manual: sec.colsManual, bookBefore }
// "השווה"
columnsDialog('notes')
await wait(200)
const row2 = dlg().querySelector(`tr[data-sys="${ext.id}"]`)
row2.querySelector('button').click()
o.sameHidden = row2.querySelector('button').hidden
ok()
await wait(200)
o.afterSame = ext.pwCols
// רמת סגנון: מה שקובע עכשיו – והמעבר לשם
columnsDialog('body')
await wait(200)
dlg().querySelector('.cols-preset[data-n="2"]').click()
ok()
await wait(300)
columnsDialog()
await wait(200)
o.nowStyle = /בסגנון/.test(dlg().querySelector('.cols-now').textContent)
dlg().querySelector('.cols-now button').click()
o.jump = dlg().querySelector('.cols-level.on')?.dataset.level
;[...dlg().querySelectorAll('.dlg-foot button')].find(b => b.textContent === 'ביטול').click()
await wait(100)

// הסרגל: "טורים לפסקאות" רק עם בחירה
app.prefs.ribbonTab = 'page'
app.emit('ribbon')
const v = app.view
v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, 3)))
await wait(300)
o.groupEmpty = !!document.querySelector('[data-g="l_cols"]')
v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, 3, 8)))
await wait(300)
o.groupSel = !!document.querySelector('[data-g="l_cols"]')
o.bigButton = !!document.querySelector('[data-g="l_sections"]')
return o
