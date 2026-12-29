// הדפסת חוברת (ui/pages/booklet.js) – סדר העמודים לקיפול (כריכה מימין/משמאל, עמודים ריקים בסוף),
// בניית הגיליונות מעמודי ההדפסה, וחיבור להדפסה הרגילה דרך printRoot.
const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const B = await import('ky/src/ui/pages/booklet.js')
const o = {}
o.rtl8 = JSON.stringify(B.bookletOrder(8, true))
o.ltr8 = JSON.stringify(B.bookletOrder(8, false))
o.rtl6 = JSON.stringify(B.bookletOrder(6, true))
// גיליונות מעמודים מדומים
const root = document.createElement('div')
root.append(Object.assign(document.createElement('style'), { textContent: '@page{size:148mm 210mm;margin:0}' }))
for (let k = 1; k <= 6; k++) {
  const d = document.createElement('div')
  d.dataset.n = k
  root.append(d)
}
o.sheets = B.imposeBooklet(root, { rtl: true, paper: 'a4' })
o.page = root.querySelector('style').textContent
o.faces = [...root.querySelectorAll('.booklet-spread')]
  .map(s => [...s.children].map(h => h.firstElementChild?.dataset.n || '-').join('|'))
  .join(' ')
// בהדפסה אמיתית: חיבור בפריסת הדפסה, window.print מוחלף
app.prefs.newDocLayout = 'print'
const F = await import('ky/src/io/fileops.js')
const M = await import('ky/src/doc/model.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const PL = await import('ky/src/ui/pages/printlayout.js')
const { beforeNextPrint } = await import('ky/src/ui/pages/pdfprint.js')
const { printCurrent } = await import('ky/src/ui/pages/printmode.js')
const long = 'והנה בגמרא מבואר שהדין כך הוא, ואף שיש מקום לומר אחרת, מכל מקום העיקר כדברי הראשונים. '
const meta = PL.applyNewDocLayout(M.newDocMeta('חוברת'))
meta.layout.page.w = 148
meta.layout.page.h = 210
F.addTab(
  F.makeTab(S.nodes.doc.create(null, [S.nodes.paragraph.create({ id: newId() }, S.text(long.repeat(60)))]), meta)
)
app.ui.setView('write')
app.ui.writeLayout('pages')
await w(2500)
const n = app.pageWrite.pages.length
const real = window.print
let printed = 0
window.print = () => {
  printed++
}
beforeNextPrint(r => B.imposeBooklet(r, { rtl: true, paper: 'a4' }))
await printCurrent()
await w(800)
window.print = real
const pr = document.getElementById('print-root')
o.real = {
  pages: n > 1,
  sheets: pr?.querySelectorAll('.booklet-sheet').length === Math.ceil(n / 4) * 2,
  page: pr?.querySelector('style')?.textContent.includes('297mm 210mm'),
  printed: printed > 0
}
window.dispatchEvent(new Event('afterprint'))
// הכפתור בסרגל והחלון
const { runCommand } = await import('ky/src/commands.js')
runCommand('print_booklet')
await w(400)
o.dialog = !![...document.querySelectorAll('.dlg')].find(d => d.textContent.includes('הדפסת חוברת'))
document
  .querySelectorAll('.dlg')
  .forEach(d => [...d.querySelectorAll('button')].find(b => b.textContent === 'ביטול')?.click())
o.errors = app.errors.length
return o
