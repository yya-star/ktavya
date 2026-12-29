// סגנונות הביאורים בחלונית הסגנונות: "גוף הביאורים" ושורה לכל מערכת; העריכה נשמרת במערכת עצמה;
// הזחת שורה שנייה של מערכת ביאורים גם בפריסת הדפסה
const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const o = {}
app.ui.stylesPane()
await w(400)
const rows = () => [...document.querySelectorAll('.outline .sp-row')]
const sec = [...document.querySelectorAll('.outline .sp-sec')].find(x => x.textContent === 'ביאורים')
o.section = !!sec
const sys = app.meta.systems[0]
o.rows = rows().filter(r => r.textContent.startsWith('גוף הביאורים') || r.textContent.startsWith(sys.name)).length >= 2
// מערכת: הזחת שורה שנייה ושורה אחרונה במרכז
const was = { smartIndent: sys.smartIndent, lastCenter: sys.lastCenter }
rows()
  .find(r => r.textContent.startsWith(sys.name))
  .click()
await w(200)
let dlg = [...document.querySelectorAll('.dlg')].at(-1)
o.sysTitle = dlg.querySelector('h2,h3,.dlg-title')?.textContent.includes(sys.name)
const boxes = dlg.querySelectorAll('input[type=checkbox]')
boxes.forEach(b => (b.checked = true))
;[...dlg.querySelectorAll('button')].find(b => b.textContent === 'עדכון').click()
document.activeElement?.blur?.()
await w(700)
o.sysSaved = sys.smartIndent === true && sys.lastCenter === true
o.desc = rows()
  .find(r => r.textContent.startsWith(sys.name))
  ?.title.includes('שורה אחרונה במרכז')
Object.assign(sys, was)
// גוף הביאורים: חלון הסגנון בלי הזחה ובלי טורים
rows()
  .find(r => r.textContent.startsWith('גוף הביאורים'))
  .click()
await w(200)
dlg = [...document.querySelectorAll('.dlg')].at(-1)
o.bodyNoIndent =
  !dlg.querySelector('select[aria-label="הזחה מיוחדת"]') && !dlg.querySelector('select[aria-label="טורים"]')
o.bodyHasFont = !!dlg.querySelector('input[type=number]')
;[...dlg.querySelectorAll('button')].find(b => b.textContent === 'ביטול').click()
app.metaChanged()
// פריסת הדפסה: הזחת שורה שנייה של מערכת הביאורים גם בביאור שלא בעריכה
const F = await import('ky/src/io/fileops.js')
const PL = await import('ky/src/ui/pages/printlayout.js')
const { sampleDoc } = await import('ky/src/doc/sample.js')
const { schema } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const d = sampleDoc()
PL.applyNewDocLayout(d.meta)
d.meta.settings.printLayout = true
const s1 = d.meta.systems.find(x => x.id === 's1')
s1.smartIndent = true
const N = schema.nodes
const para = N.paragraph.create({ id: newId() }, [
  schema.text('פסקה עם ביאור ארוך'),
  N.note.create({ id: newId('n'), sys: 's1' }, schema.text('ראשונה שנייה ' + 'ועוד מילים רבות בביאור הזה '.repeat(12)))
])
F.addTab(F.makeTab(d.doc.type.create(d.doc.attrs, [para, ...d.doc.content.content]), d.meta))
document.querySelectorAll('.dlg').forEach(x => x.closest('.dlg-wrap,.overlay')?.remove())
app.prefs.writeLayout = 'pages'
app.ui.setView('split')
await w(300)
app.ui.setView('write')
await Promise.race([new Promise(r => app.once('pagewrite', r)), w(6000)])
await w(500)
const txt = [...document.querySelectorAll('.pw-sys[data-sys="s1"] .pw-txt')].find(t =>
  t.textContent.includes('ראשונה שנייה')
)
o.pwIndent =
  !!txt && txt.classList.contains('smart-indent') && parseFloat(txt.style.getPropertyValue('--ky-indent')) > 5
return o
