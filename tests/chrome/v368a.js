// "יישור טורים": סוף הטורים באותו גובה בלחיצה (שורה בודדת בקצה טור, ריווח זעיר, וצמצום/ריווח של פסקה במספר שורות
// אי־זוגי) – פעולה אחת לביטול; בזמן הכתיבה בלי איזון; שינוי בחיבור מבטל את היישור
const { app } = await import('ky/src/ctx.js')
const M = await import('ky/src/doc/model.js')
const F = await import('ky/src/io/fileops.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const PL = await import('ky/src/ui/pages/printlayout.js')
const { colBottoms } = await import('ky/src/ui/pages/pagewrite/colbal.js')
const { alignColumns } = await import('ky/src/ui/pages/colalign.js')
const { undo } = await import('prosemirror-history')
const { services } = await import('ky/src/ctx/services.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const long = 'והנה בגמרא מבואר שהדין כך הוא, ואף שיש מקום לומר אחרת, מכל מקום העיקר כדברי הראשונים. '
const p = t => S.nodes.paragraph.create({ id: newId() }, S.text(t)),
  h = t => S.nodes.heading.create({ id: newId(), level: 1 }, S.text(t))
const spread = () =>
  Math.round(Math.max(0, ...colBottoms(app.view.dom, 2).map(c => (c.length > 1 ? Math.max(...c) - Math.min(...c) : 0))))
const open = async kids => {
  const meta = PL.applyNewDocLayout(M.newDocMeta('טורים'))
  meta.layout.body.columns = 2
  meta.settings.printLayout = true
  meta.styles.heading[1] = { ...meta.styles.heading[1], cols: 1 }
  F.addTab(F.makeTab(S.nodes.doc.create(null, kids), meta))
  app.ui.writeLayout('flow')
  await w(300)
  app.ui.writeLayout('pages')
  await w(2500)
}
const o = {}
// שתי פסקאות של 6 ו־8 שורות: בלי שורה בודדת בקצה – 6 מול 8
await open([h('א'), p(long.repeat(3)), p(long.repeat(4)), h('ב')])
o.typingUneven = spread() > 20
o.noRulesWhileTyping = document.getElementById('pw-colbal-css').textContent === ''
const run = alignColumns()
await w(30)
o.progress = !!document.querySelector('.colalign-bar')
await run
await w(300)
o.aligned = spread() <= 1
o.noProgressAfter = !document.querySelector('.colalign-bar')
// שינוי בחיבור – היישור נשאר כמו שהוא (לא מבוטל ולא מחושב מחדש); לפני הדפסה עדיין נשאלים
const css = document.getElementById('pw-colbal-css').textContent
app.view.dispatch(app.view.state.tr.insertText('א', 3))
await w(2000)
o.keptOnEdit = css !== '' && document.getElementById('pw-colbal-css').textContent === css
o.staleAfterEdit = services.pageWrite.alignedDoc !== app.view.state.doc
// פסקה אחת במספר שורות אי־זוגי: מתרווחת מעט; Ctrl+Z אחד מחזיר
await open([h('א'), p(long.repeat(4) + 'סוף.'), h('ב')])
o.oddUneven = spread() > 20
await alignColumns()
await w(300)
o.oddAligned = spread() <= 1
const track = () => app.view.state.doc.child(1).attrs.track
o.track = Math.abs(track() || 0) > 0 && Math.abs(track()) <= 20
undo(app.view.state, app.view.dispatch)
o.undoOne = !track()
// פסקה שנחתכת בגבול עמוד: השורה הנסתרת לפני הגבול בלי גובה, והטור השמאלי לא נשאר קצר בשורה
await open([h('א'), ...Array.from({ length: 9 }, (_, i) => p(long.repeat(4 + (i % 3)) + 'סוף.'))])
await alignColumns()
await w(300)
const cin = app.view.dom.querySelector('.pw-w.pw-cin')
o.pageCutAligned = !!cin && !!cin.closest('.pw-cinp') && spread() <= 1
// יישור אוטומטי (אפשרות בחלון "טורים"): כמה שניות אחרי השינוי האחרון, בלי חלון
app.prefs.colAutoAlign = true
await open([h('א'), p(long.repeat(3)), p(long.repeat(4)), h('ב')])
app.view.dispatch(app.view.state.tr.insertText('ב', 3))
await w(800)
o.autoWaits = !document.querySelector('.colalign-bar') && spread() > 20
await w(9000)
o.autoAligned = spread() <= 1 && !document.querySelector('.colalign-bar')
// הקלדה באמצע יישור אוטומטי – היישור נעצר, מה שהוקלד נשאר, ויישור חדש אחרי ההפסקה הבאה
await open([h('א'), p(long.repeat(3)), p(long.repeat(4)), h('ב')])
app.view.dispatch(app.view.state.tr.insertText('ג', 3))
for (let i = 0; i < 100 && !services.pageWrite.aligning; i++) await w(100)
const wasAligning = services.pageWrite.aligning
app.view.dispatch(app.view.state.tr.insertText('דדד', 3))
for (let i = 0; i < 50 && services.pageWrite.aligning; i++) await w(100)
o.autoStops = wasAligning && !services.pageWrite.aligning && app.view.state.doc.textContent.includes('דדד')
await w(9000)
o.autoAgain = spread() <= 1
app.prefs.colAutoAlign = false
// מקומות: ברצועה ובתפריט הלחיצה הימנית
app.prefs.ribbonTab = 'page'
app.emit('ribbon')
await w(300)
o.ribbon = !!document.querySelector('[data-cmd="columns_align"], [data-id="columns_align"]')
return o
