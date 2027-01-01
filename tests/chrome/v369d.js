// הגדרות › למפתחים: חזרה לאיזון הטורים הקודם (בזמן הכתיבה, בלי שאלה לפני הדפסה) ולסידור הרצועה
const { app } = await import('ky/src/ctx.js')
const M = await import('ky/src/doc/model.js')
const F = await import('ky/src/io/fileops.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const PL = await import('ky/src/ui/pages/printlayout.js')
const { offerAlign } = await import('ky/src/ui/pages/colalign.js')
const { runCommand } = await import('ky/src/commands.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const long = 'והנה בגמרא מבואר שהדין כך הוא, ואף שיש מקום לומר אחרת, מכל מקום העיקר כדברי הראשונים. '
const p = t => S.nodes.paragraph.create({ id: newId() }, S.text(t))
const css = () => document.getElementById('pw-colbal-css').textContent
const meta = PL.applyNewDocLayout(M.newDocMeta('טורים'))
meta.layout.body.columns = 2
meta.settings.printLayout = true
const h = t => S.nodes.heading.create({ id: newId(), level: 1 }, S.text(t))
meta.styles.heading[1] = { ...meta.styles.heading[1], cols: 1 }
const kids = [
  h('א'),
  p(long.repeat(3)),
  p(long.repeat(2)),
  p(long),
  p(long.repeat(4)),
  h('ב'),
  p(long.repeat(2)),
  p(long),
  p(long.repeat(3)),
  p(long.repeat(5))
]
F.addTab(F.makeTab(S.nodes.doc.create(null, kids), meta))
app.ui.writeLayout('pages')
await w(2500)
const o = {}
const pages = css() // היישור של כל עמוד, שנמדד עם העימוד
o.newPageRules = pages !== ''
// הגדרות › למפתחים
runCommand('settings')
await w(500)
const dlg = [...document.querySelectorAll('.dlg')].at(-1)
dlg.querySelector('[data-topic="dev"]')?.click()
await w(300)
o.tab = dlg.querySelector('.set-title')?.textContent
const selects = [...dlg.querySelectorAll('select')]
o.choices = selects.map(s => [...s.options].map(x => x.value).join('/'))
const colSel = selects.find(s => [...s.options].some(x => x.value === 'typing'))
colSel.value = 'typing'
colSel.dispatchEvent(new Event('change'))
await w(2000)
o.pref = app.prefs.colAlign
o.typingRules = css().length > 0 && !css().includes('orphans:1')
o.noQuestion = await Promise.race([offerAlign(), w(800).then(() => 'asked')])
colSel.value = 'button'
colSel.dispatchEvent(new Event('change'))
await w(2000)
o.backPageRules = css() === pages
dlg.querySelector('.dlg-x')?.click()
return o
