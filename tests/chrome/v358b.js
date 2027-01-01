// חיבור גדול מאוד: נפתח בחלון הכתיבה גם כשהתצוגה היא דפים, עם הודעה וכפתורים "פתח בפעם הזאת" ו"פתח תמיד".
// גם תצוגת הדפים של חלון הכתיבה (פריסת הדפסה) מתחלפת לרציפה, והכפתור מחזיר אותה. בטורים הסף נמוך יותר.
// מעבר לתצוגת הדפים בחיבור גדול – אזהרה עם בחירה.
// שורת המצב: בחלון צר הפריטים לא נשברים לשתי שורות (גובה שורה אחת)
const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const F = await import('ky/src/io/fileops.js')
const { HUGE_DOC_SIZE } = await import('ky/src/io/fileops/tabs.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const o = {}
// שורת המצב ברוחב 1100 בתצוגת כתיבה ועימוד
app.ui.setView('split')
await w(800)
const st = document.querySelector('.status')
o.statusOneLine = st.getBoundingClientRect().height <= 34
o.statusFits = st.scrollWidth <= st.clientWidth + 1
// שם סגנון ארוך: מקוצר, בשורה אחת, והשם המלא בריחוף
const pos = st.querySelector('.st-pos')
pos.textContent = 'סגנון: פסקה עם דיבור המתחיל ועוד מילים רבות בשם'
o.longStyleOneLine = st.getBoundingClientRect().height <= 34 && pos.getBoundingClientRect().width <= 191
// חיבור גדול
const line = 'וזה לשון הטקסט הארוך שחוזר על עצמו כדי לבדוק חיבור גדול מאוד. '.repeat(6)
const paras = []
let size = 0
while (size <= HUGE_DOC_SIZE + 1000) {
  paras.push(S.nodes.paragraph.create(null, S.text(line)))
  size += line.length + 2
}
const t0 = performance.now()
F.addTab(F.makeTab(S.nodes.doc.create(null, paras), newDocMeta('גדול')))
await w(300)
o.viewAfterOpen = app.prefs.view
o.toast = !!document.querySelector('.toast')?.textContent.includes('גדול מאוד')
o.fastMs = performance.now() - t0 < 15000
// חיבור רגיל – התצוגה לא משתנה
app.ui.setView('split')
F.addTab(F.makeTab(S.nodes.doc.create(null, [S.nodes.paragraph.create(null, S.text('קצר'))]), newDocMeta('קטן')))
await w(300)
o.smallKeepsView = app.prefs.view
// פריסת הדפסה, חלון הכתיבה בתצוגת דפים בלי חלונית העימוד
app.ui.setView('write')
app.ui.writeLayout('pages')
await w(300)
const big = newDocMeta('גדול בדפים')
big.settings.printLayout = true
F.addTab(F.makeTab(S.nodes.doc.create(null, paras), big))
await w(300)
o.hugeWriteFlow = app.prefs.writeLayout
const toast = [...document.querySelectorAll('.toast')].findLast(x => x.textContent.includes('גדול מאוד'))
toast?.querySelector('button')?.click()
await w(300)
o.backToPages = app.prefs.writeLayout
// בטורים – סף נמוך יותר: חיבור בגודל ביניים בשני טורים נפתח ברציף, ובלי טורים – בדפים
const { HUGE_COLS_SIZE } = await import('ky/src/io/fileops/tabs.js')
const mid = []
for (let s = 0; s <= HUGE_COLS_SIZE + 1000; s += line.length + 2) mid.push(S.nodes.paragraph.create(null, S.text(line)))
const midDoc = cols => {
  const m = newDocMeta('בינוני')
  m.settings.printLayout = true
  if (cols) m.layout.body.columns = 2
  return m
}
for (const cols of [true, false]) {
  app.ui.writeLayout('pages')
  await w(200)
  F.addTab(F.makeTab(S.nodes.doc.create(null, mid), midDoc(cols)))
  await w(300)
  o[cols ? 'midColsFlow' : 'midPlainPages'] = app.prefs.writeLayout
}
// מעבר לתצוגת הדפים בחיבור גדול (פקודה, כפתור): אזהרה. "להישאר" – רציף; "בפעם הזאת" – דפים, ולא שואלים שוב בחיבור הזה. "תמיד" – גם לא בחיבור אחר
const { runCommand } = await import('ky/src/commands.js')
app.ui.writeLayout('flow')
F.addTab(F.makeTab(S.nodes.doc.create(null, mid), midDoc(true)))
await w(300)
const answer = async label => {
  runCommand('write_pages')
  await w(300)
  const dlg = [...document.querySelectorAll('dialog[open], .dlg')].at(-1)
  o.warnText = o.warnText || !!dlg?.textContent.includes('גדול מאוד')
  ;[...(dlg?.querySelectorAll('button') || [])].find(b => b.textContent.includes(label))?.click()
  await w(300)
  return app.prefs.writeLayout
}
o.warnStay = await answer('להישאר')
o.warnAnyway = await answer('בפעם הזאת')
app.ui.writeLayout('flow')
runCommand('write_pages')
await w(300)
o.noSecondWarning = app.prefs.writeLayout
app.ui.writeLayout('flow')
F.addTab(F.makeTab(S.nodes.doc.create(null, mid), midDoc(true)))
await w(300)
o.onceForOneDoc = app.prefs.hugePages !== true
o.warnAlways = await answer('תמיד')
app.ui.writeLayout('flow')
F.addTab(F.makeTab(S.nodes.doc.create(null, mid), midDoc(true)))
await w(300)
runCommand('write_pages')
await w(300)
o.alwaysNextDoc = app.prefs.writeLayout
app.prefs.hugePages = false
app.ui.writeLayout('flow')
app.ui.setView('write')
return o
