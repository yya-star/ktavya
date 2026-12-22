// חלונית העימוד – עימוד חלקי: ברירת המחדל מעמדת רק עד העמוד שעל המסך, מיד בכל שינוי. השאר – בגלילה,
// ברענון (⟳) ולפני הדפסה; שינוי אחרי העמודים שעומדו – בלי עימוד; העמודים הקודמים נשארים מעומעמים עד שמעמדים אותם. "מתי" – גם אחרי הפסקה ובשמירה
const { app } = await import('ky/src/ctx.js')
const M = await import('ky/src/doc/model.js')
const F = await import('ky/src/io/fileops.js')
const { PREF_DEFAULTS } = await import('ky/src/io/storage.js')
const { events } = await import('ky/src/ctx/events.js')
const { docState } = await import('ky/src/ctx/doc.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const idle = async () => {
  await w(200)
  while (app.pv.state.running) await w(50)
}
const o = { defaults: [PREF_DEFAULTS.paneScope, PREF_DEFAULTS.paneRefresh] }
app.prefs.paneScope = 'visible'
app.prefs.paneRefresh = 'change'
const meta = M.newDocMeta('חלקי')
const paras = []
for (let i = 0; i < 220; i++)
  paras.push(S.nodes.paragraph.create({ id: newId() }, S.text(i + ' טקסט לבדיקת העימוד החלקי בחלונית. '.repeat(9))))
F.addTab(F.makeTab(S.nodes.doc.create(null, paras), meta))
app.ui.setView('split')
await w(800)
await idle()
const st = app.pv.state
const btn = document.querySelector('.pv-refresh')
const pane = document.querySelector('.pages-wrap').parentElement
o.partialAtOpen = st.result.partial === true
o.fewPages = st.result.pages.length <= 8
o.markedStale = btn.classList.contains('stale')
// הקלדה בראש החיבור – מתעמד מיד, עדיין חלקי
let r0 = st.result
const v = app.view
v.dispatch(v.state.tr.insertText('חדש ', 3))
await idle()
o.typedLayout = st.result !== r0 && st.result.partial
// שינוי בסוף החיבור – אחרי העמודים שעומדו: לא מעמדים
r0 = st.result
v.dispatch(v.state.tr.insertText('סוף ', v.state.doc.content.size - 2))
await w(600)
await idle()
o.skipAfterLaid = st.result === r0 && btn.classList.contains('stale')
// גלילה לסוף – עוד עמודים
const n0 = st.result.pages.length
pane.scrollTop = pane.scrollHeight
pane.dispatchEvent(new Event('scroll'))
await idle()
o.scrollMore = st.result.pages.length > n0
// רענון – הכל
btn.click()
await idle()
o.fullOnClick = st.result.partial === false && !btn.classList.contains('stale')
const all = st.result.pages.length
o.manyPages = all > 20
// שינוי בראש החיבור אחרי עימוד מלא: מתכנס – שאר העמודים מהעימוד המלא, והכל נשאר מעומד
pane.scrollTop = 0
v.dispatch(v.state.tr.insertText('עוד ', 3))
await idle()
o.convergedFull = st.result.partial === false && st.result.timing.converged != null && st.result.pages.length === all
o.noOldTail = !document.querySelector('.sheet-shell.pv-old')
// פסקה חדשה בראש החיבור – אין התכנסות: מעמד עד המסך, השאר נשארים מעומעמים
v.dispatch(v.state.tr.split(3))
await idle()
o.partialAgain = st.result.partial === true
o.oldTail = document.querySelectorAll('.sheet-shell.pv-old').length === st.total - st.result.pages.length
o.totalKept = st.total >= all
// אחרי הפסקה: לא מיד
app.prefs.paneRefresh = 'pause'
r0 = st.result
v.dispatch(v.state.tr.insertText('א', 3))
await w(500)
o.pauseNotYet = st.result === r0
await w(1800)
await idle()
o.pauseLater = st.result !== r0
// בשמירה: רק אחרי שמירה לקובץ
app.prefs.paneRefresh = 'save'
r0 = st.result
v.dispatch(v.state.tr.insertText('ב', 3))
await w(900)
o.saveNotYet = st.result === r0
docState.tab.dirty = false
events.emit('saved')
await idle()
o.saveLayout = st.result !== r0
// "כל החיבור"
app.prefs.paneScope = 'all'
app.prefs.paneRefresh = 'change'
v.dispatch(v.state.tr.insertText('ג', 3))
await w(300)
await idle()
o.scopeAll = st.result.partial === false && !document.querySelector('.sheet-shell.pv-old')
app.prefs.paneScope = 'all'
app.prefs.paneRefresh = 'auto'
return o
