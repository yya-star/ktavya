// תיקונים שנבדקו מחבילה חיצונית (3.27.x) והועברו: שמירה בשם בהתראת כשל לחיבור שנכשל, טיוטות בתור,
// נקודת שחזור לחיבור שממנו נפתחה, מעבר עמוד כשמעבר מקטע מסומן, חלון מקטע שבודק שהחיבור לא השתנה.
const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const F = await import('ky/src/io/fileops.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const { NodeSelection, TextSelection } = await import('prosemirror-state')
const { runCommand } = await import('ky/src/commands.js')
const { store } = await import('ky/src/io/storage.js')
const p = t => S.nodes.paragraph.create({ id: newId() }, S.text(t))
const open = async (title, kids) => {
  F.addTab(F.makeTab(S.nodes.doc.create(null, kids), newDocMeta(title)))
  await w(400)
  return app.tab
}
const dlg = () => [...document.querySelectorAll('.dlg')].at(-1)
const o = {}

// 1. מעבר עמוד כשמעבר מקטע בסוף החיבור מסומן
const A = await open('א', [p('פסקה ראשונה'), S.nodes.section_break.create({ id: newId(), start: 'continuous' })])
let v = app.view,
  sbPos = -1
v.state.doc.forEach((n, pos) => {
  if (n.type.name === 'section_break') sbPos = pos
})
v.dispatch(v.state.tr.setSelection(NodeSelection.create(v.state.doc, sbPos)))
let err = null
try {
  runCommand('page_break')
} catch (e) {
  err = String(e)
}
const types = []
app.view.state.doc.forEach(n => types.push(n.type.name))
o.pageBreakAfterSection = !err && JSON.stringify(types) === '["paragraph","section_break","page_break","paragraph"]'
o.caretInNewPara =
  app.view.state.selection.$from.parent.type.name === 'paragraph' && app.view.state.selection.$from.index(0) === 3

// 2. חלון המקטע: החיבור השתנה מאז שנפתח – לא מוסיפים
const { sectionDialog } = await import('ky/src/ui/dialogs/section.js')
v = app.view
v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, 3)))
sectionDialog(null)
await w(200)
v.dispatch(v.state.tr.insertText('שינוי ', 3))
const before = app.view.state.doc.childCount
dlg().querySelector('.dlg-foot button.pri,.dlg-foot button').click()
await w(200)
o.sectionStaleBlocked = app.view.state.doc.childCount === before
// ובלי שינוי – מוסיפים
document.querySelectorAll('.dlg').forEach(d => d.querySelector('.dlg-foot button:last-child')?.click())
await w(100)
sectionDialog(null)
await w(200)
dlg().querySelector('.dlg-foot button.pri,.dlg-foot button').click()
await w(200)
let sbs = 0
app.view.state.doc.forEach(n => {
  if (n.type.name === 'section_break') sbs++
})
o.sectionAdds = sbs === 2

// 3. נקודת שחזור: מחליפים לשונית בזמן הקלדת התיאור – נשמרת לחיבור המקורי
const B = await open('ב', [p('חיבור שני')])
F.switchTab(A)
await w(200)
const snapAt = app.tab
const pr = app.file.snapshot()
await w(300)
const sw = app.tabs.find(t => t !== snapAt)
F.switchTab(sw)
await w(200)
const okBtn =
  [...dlg().querySelectorAll('.dlg-foot button')].find(b => /אישור|שמירה|OK/.test(b.textContent)) ||
  dlg().querySelector('.dlg-foot button')
okBtn.click()
await pr
await w(200)
const vs = await store.versions(snapAt.docId),
  vs2 = await store.versions(sw.docId)
o.snapshotSwitched = app.tab === sw
o.snapshotOwnTab = vs.some(x => x.kind === 'manual') && !vs2.some(x => x.kind === 'manual')

// 4. טיוטות: כתיבה ראשונה איטית וכתיבה שנייה של אותו חיבור – נשמר התוכן האחרון
const put = store.putDraft.bind(store),
  order = []
let slow = true
store.putDraft = async r => {
  const mine = slow
  slow = false
  if (mine) await w(300)
  order.push(r.json.includes('טקסט מאוחר') ? 'late' : 'early')
  return put(r)
}
const tab = app.tab
v = app.view
const s1 = F.saveDraft(tab)
await w(20)
v.dispatch(v.state.tr.insertText('טקסט מאוחר ', 1))
const s2 = F.saveDraft(tab)
await Promise.all([s1, s2])
store.putDraft = put
const d = await store.getDraft(tab.docId)
o.draftOrder = JSON.stringify(order) === '["early","late"]'
o.draftLatest = !!d && d.json.includes('טקסט מאוחר')

// 5. שמירה שנכשלה: "שמירה בשם" בהתראה שומרת את החיבור שנכשל גם אם הלשונית התחלפה
const failTab = app.tab
failTab.handle = {
  name: 'x.ktav',
  getFile: async () => ({ text: async () => '', lastModified: 0, size: 0 }),
  createWritable: async () => {
    throw new Error('נעול')
  }
}
failTab.lastWritten = '' // כמו אחרי פתיחה: התוכן הידוע של הקובץ (בלעדיו השמירה שואלת לפני דריסה)
const alerts = [],
  origAlert = app.alert
app.alert = (k, m, a, op) => {
  alerts.push({ a, op })
  return origAlert(k, m, a, op)
}
const ce = console.error
console.error = () => {}
await app.file.save()
await w(200)
console.error = ce
app.alert = origAlert
const other = app.tabs.find(t => t !== failTab)
F.switchTab(other)
await w(200)
let picked = null
const FS = window.showSaveFilePicker
window.showSaveFilePicker = async opt => {
  picked = opt.suggestedName
  throw Object.assign(new Error('abort'), { name: 'AbortError' })
}
const act = alerts.at(-1)?.a?.find(x => x.label === 'שמירה בשם')
if (act) await act.run()
await w(200)
window.showSaveFilePicker = FS
o.saveAlertShown = !!act && alerts.at(-1).op?.tab === failTab
o.saveAsFailedTab = app.tab === other && !!picked && picked.startsWith(failTab.fileName || failTab.meta.title)
delete failTab.handle
return o
