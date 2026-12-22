// גופן וגודל הכותרות ומספר העמוד: פריסת הדפסה (גם בעותק להדפסה), עימוד הספר, Word והחלון
const { app } = await import('ky/src/ctx.js')
const { schema } = await import('ky/src/doc/schema.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const F = await import('ky/src/io/fileops.js')
const wait = ms => new Promise(r => setTimeout(r, ms))
const o = {}
const N = schema.nodes
const long = 'והנה בגמרא מבואר שהדין כך הוא, ואף שיש מקום לומר אחרת, מכל מקום העיקר כדברי הראשונים. '
const kids = [N.heading.create({ id: 'h1', level: 1 }, schema.text('פרק ראשון'))]
for (let i = 0; i < 20; i++) kids.push(N.paragraph.create({ id: 'a' + i }, schema.text(long.repeat(3))))
const D = N.doc.create(null, kids)
const mkMeta = () => {
  const m = newDocMeta('שם החיבור')
  Object.assign(m.layout.page, { hfFont: 'David', hfSize: 13 })
  return m
}
const fontOf = e => (e ? { david: e.style.fontFamily.includes('David'), size: e.style.fontSize } : null)
// פריסת הדפסה
app.ui.writeLayout?.('pages')
await wait(300)
const m1 = mkMeta()
m1.settings.printLayout = true
F.addTab(F.makeTab(D, m1))
await wait(2500)
o.print = { head: fontOf(document.querySelector('.pw-head')), num: fontOf(document.querySelector('.pw-num.pl')) }
// העותק להדפסה
const { sheetContext, buildSheets } = await import('ky/src/ui/pages/printsheet.js')
const host = document.createElement('div')
document.body.append(host)
buildSheets(sheetContext(app.pageWrite), [1], host)
o.sheet = fontOf(host.querySelector('.pw-head'))
host.remove()
// בלי הגדרה – כמו קודם
const P1 = app.meta.layout.page
delete P1.hfFont
delete P1.hfSize
const { editorHooks } = await import('ky/src/ctx/editor.js')
editorHooks.metaChanged()
await wait(1500)
o.plain = fontOf(document.querySelector('.pw-head'))
// עימוד הספר
F.addTab(F.makeTab(D, mkMeta()))
await wait(500)
app.ui.setView('pages')
await wait(4000)
const pg = document.querySelectorAll('article.adaptive-page')[1]
o.book = { head: fontOf(pg?.querySelector('.phead')), num: fontOf(pg?.querySelector('.pnum')) }
app.ui.setView('write')
await wait(300)
// Word
const { wordHeadersFooters } = await import('ky/src/io/export/docxhf.js')
const runs = []
wordHeadersFooters(mkMeta(), (t, m, x) => (runs.push(x), '<w:r/>'))
o.word = runs.length > 0 && runs.every(x => x.font === 'David' && x.size === 13)
// החלון
F.addTab(F.makeTab(D, newDocMeta('ד')))
await wait(400)
const { runCommand } = await import('ky/src/commands.js')
runCommand('header_footer')
await wait(400)
const dlg = [...document.querySelectorAll('.dlg')].at(-1)
const fs = dlg.querySelector('.hfz-font select'),
  sz = dlg.querySelector('.hfz-font input')
o.dialog = !!fs && !!sz
fs.value = [...fs.options].find(x => x.value === 'David') ? 'David' : fs.options[1].value
fs.dispatchEvent(new Event('change'))
sz.value = '12'
sz.dispatchEvent(new Event('change'))
;[...dlg.querySelectorAll('.btn')].find(x => x.textContent === 'החלה').click()
await wait(200)
const P = app.meta.layout.page
o.applied = { font: !!P.hfFont, size: P.hfSize }
return o
