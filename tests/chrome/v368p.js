// לפני הדפסה / PDF / תצוגה מקדימה: טורים שלא יושרו – הצעה ליישר (יישור והמשך / המשך בלי יישור / ביטול)
const { app } = await import('ky/src/ctx.js')
const M = await import('ky/src/doc/model.js')
const F = await import('ky/src/io/fileops.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const PL = await import('ky/src/ui/pages/printlayout.js')
const { offerAlign } = await import('ky/src/ui/pages/colalign.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const long = 'והנה בגמרא מבואר שהדין כך הוא, ואף שיש מקום לומר אחרת, מכל מקום העיקר כדברי הראשונים. '
const p = t => S.nodes.paragraph.create({ id: newId() }, S.text(t)),
  h = t => S.nodes.heading.create({ id: newId(), level: 1 }, S.text(t))
const meta = PL.applyNewDocLayout(M.newDocMeta('טורים'))
meta.layout.body.columns = 2
meta.settings.printLayout = true
// פסקה אחת במספר שורות אי־זוגי: בלי ריווח של האותיות טור אחד קצר בשורה, ולכן יש מה לשאול
meta.styles.heading[1] = { ...meta.styles.heading[1], cols: 1 }
F.addTab(F.makeTab(S.nodes.doc.create(null, [h('א'), p(long.repeat(4) + 'סוף.'), h('ב')]), meta))
app.ui.writeLayout('flow')
await w(300)
app.ui.writeLayout('pages')
await w(2500)
const o = {}
const answer = async label => {
  const r = offerAlign()
  await w(150)
  const dlg = [...document.querySelectorAll('.dlg')].at(-1)
  const asked = !!dlg && /ליישר/.test(dlg.textContent)
  ;[...(dlg?.querySelectorAll('.dlg-foot button') || [])].find(b => b.textContent === label)?.click()
  return { asked, go: await r }
}
o.skip = await answer('המשך בלי יישור')
o.cancel = await answer('ביטול')
o.align = await answer('יישור והמשך')
await w(300)
// אחרי היישור – בלי שאלה
o.afterAlign = await Promise.race([offerAlign(), w(1000).then(() => 'asked')])
return o
