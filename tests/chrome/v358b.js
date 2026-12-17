// חיבור גדול מאוד: נפתח בחלון הכתיבה גם כשהתצוגה היא דפים, עם הודעה וכפתור "תצוגת דפים בכל זאת".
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
app.ui.setView('write')
return o
