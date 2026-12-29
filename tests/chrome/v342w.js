// חלון הייצוא ל־Word מראה מה עלול להשתנות (io/export/docxwarn.js) – רק כשבאמת יש משהו, ומתעדכן לפי הבחירות.
const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const M = await import('ky/src/doc/model.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const PL = await import('ky/src/ui/pages/printlayout.js')
const { docxRisks } = await import('ky/src/io/export/docxwarn.js')
const p = (t, cols = null) => S.nodes.paragraph.create({ id: newId(), cols }, S.text(t))
const o = {}
const plain = PL.applyNewDocLayout(M.newDocMeta('רגיל'), null)
plain.settings.printLayout = true
const doc = S.nodes.doc.create(null, [p('אחת'), p('שתיים')])
const modes = Object.fromEntries(plain.systems.map(s => [s.id, 'end']))
o.plain = docxRisks(doc, plain, modes).length
o.cols = docxRisks(S.nodes.doc.create(null, [p('אחת', 3), p('שתיים')]), plain, modes).map(t => t.slice(0, 14))
o.twoFoot = docxRisks(doc, plain, { ...modes, s1: 'footnote', s4: 'footnote' }).length
const tor = M.newDocMeta('תורני')
tor.settings.printLayout = false
o.torani = docxRisks(doc, tor, modes).some(t => t.includes('העימוד התורני'))
// בחלון עצמו
app.file.exportAs('docx')
await w(400)
const box = document.querySelector('.docx-risks')
o.box = !!box
const sel = document.querySelectorAll('.dlg select')
const before = box?.querySelectorAll('li').length || 0
for (const s of [...sel].slice(0, 2)) {
  s.value = 'footnote'
  s.dispatchEvent(new Event('change'))
}
await w(100)
o.updates = (box?.querySelectorAll('li').length || 0) > before
document.querySelector('.dlg .dlg-x, .dlg button:last-child')?.click()
o.errors = app.errors.length
return o
