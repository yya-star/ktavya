// כותרת עליונה ותחתונה בשלושה אזורים: פריסת הדפסה, עימוד הספר, ייצוא ל־Word והחלון
const { app } = await import('ky/src/ctx.js')
const { schema } = await import('ky/src/doc/schema.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { setZones, clearZones } = await import('ky/src/doc/headers.js')
const F = await import('ky/src/io/fileops.js')
const wait = ms => new Promise(r => setTimeout(r, ms))
const o = {}
const N = schema.nodes
const long = 'והנה בגמרא מבואר שהדין כך הוא, ואף שיש מקום לומר אחרת, מכל מקום העיקר כדברי הראשונים. '
const kids = [N.heading.create({ id: 'h1', level: 1 }, schema.text('פרק ראשון'))]
for (let i = 0; i < 14; i++) kids.push(N.paragraph.create({ id: 'a' + i }, schema.text(long.repeat(3))))
kids.push(N.heading.create({ id: 'h2', level: 2 }, schema.text('סימן ב')))
for (let i = 0; i < 14; i++) kids.push(N.paragraph.create({ id: 'b' + i }, schema.text(long.repeat(3))))
const D = N.doc.create(null, kids)
const mkMeta = () => {
  const m = newDocMeta('שם החיבור')
  m.layout.page.pageNumFmt = 'num'
  setZones(m.layout.page, {
    top: { odd: ['{שם}', '', '{פרק}'], even: ['', '', ''] },
    bottom: { odd: ['', '{עמוד} מתוך {עמודים}', ''], even: ['', '', ''] }
  })
  return m
}
// פריסת הדפסה
app.ui.writeLayout?.('pages')
await wait(300)
const m1 = mkMeta()
m1.settings.printLayout = true
F.addTab(F.makeTab(D, m1))
await wait(2500)
const heads = [...document.querySelectorAll('.pw-head.pw-zones')].map(h => [...h.children].map(s => s.textContent))
const feet = [...document.querySelectorAll('.pw-num.pw-zones')].map(h => [...h.children].map(s => s.textContent))
o.print = { head: heads[1], foot: feet[0], pages: feet.length > 1, total: feet[0]?.[1].endsWith(String(feet.length)) }
// עימוד הספר
const m2 = mkMeta()
F.addTab(F.makeTab(D, m2))
await wait(500)
app.ui.setView('pages')
await wait(4000)
const pgs = [...document.querySelectorAll('article.adaptive-page')]
const z = (pg, sel) => [...(pg.querySelector(sel)?.querySelectorAll('.hfz') || [])].map(s => s.textContent)
o.book = { head: z(pgs[1], '.phead'), foot: z(pgs[0], '.pnum'), many: pgs.length > 1 }
app.ui.setView('write')
await wait(300)
// Word
const { wordHeadersFooters } = await import('ky/src/io/export/docxhf.js')
const hf = wordHeadersFooters(mkMeta(), t => '<w:r><w:t>' + t + '</w:t></w:r>')
const part = n => hf.headParts.find(x => x[0] === n)?.[2] || ''
const hdr = part('header1.xml'),
  ftr = part('footer1.xml')
o.word = {
  tabs: (hdr.match(/<w:tab\/>/g) || []).length === 2 && hdr.includes('w:val="center"'),
  title: hdr.includes('שם החיבור'),
  styleref: hdr.includes('STYLEREF 1'),
  page: ftr.includes(' PAGE ') && ftr.includes('NUMPAGES')
}
// החלון: נפתח מהכותרת הרגילה, שדה נכנס לאזור, החלה וחזרה
F.addTab(F.makeTab(D, newDocMeta('ד')))
await wait(400)
const { runCommand } = await import('ky/src/commands.js')
runCommand('header_footer')
await wait(400)
const dlg = [...document.querySelectorAll('.dlg')].at(-1)
const ins = [...dlg.querySelectorAll('.hfz-block[data-kind="odd"] input')]
o.fromClassic = ins.map(i => i.value)
ins[0].focus()
const sel = dlg.querySelector('.hfz-tools select')
sel.value = '{עמוד}'
sel.dispatchEvent(new Event('change'))
o.inserted = ins[0].value
;[...dlg.querySelectorAll('.btn')].find(x => x.textContent === 'החלה').click()
await wait(200)
const P = app.meta.layout.page
o.applied = { top: P.hfZones?.top.odd[0], pageNum: P.pageNum, header: P.header }
clearZones(P)
o.cleared = { zones: !!P.hfZones, pageNum: P.pageNum }
return o
