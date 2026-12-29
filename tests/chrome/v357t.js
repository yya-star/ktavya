// עימוד תורני: "טורים בעימוד רגיל" בהגדרות לא משנה את טורי המדורים – לעימודים התורניים הגדרת טורים משלהם
const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const F = await import('ky/src/io/fileops.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { schema: S } = await import('ky/src/doc/schema.js')
F.addTab(F.makeTab(S.nodes.doc.create(null, [S.nodes.paragraph.create(null, S.text('טקסט'))]), newDocMeta('תורני')))
await w(300)
app.ui.setTemplate('mb')
await w(300)
const cols = () => app.meta.layout.sections.filter(s => s.position === 'bottom').map(s => s.columns || 1)
const before = cols()
app.ui.settings('layout')
await w(500)
const row = [...document.querySelectorAll('.dlg select')].find(s =>
  s.closest('.frm-row, .row, label, div')?.textContent.includes('טורים בעימוד רגיל')
)
const o = { template: app.meta.layout.template, found: !!row }
if (row) {
  row.value = row.value === '2' ? '3' : '2'
  row.dispatchEvent(new Event('change', { bubbles: true }))
  await w(200)
}
o.unchanged = JSON.stringify(cols()) === JSON.stringify(before)
document.querySelector('.dlg .dlg-close, .dlg [aria-label="סגירה"]')?.click()
return o
