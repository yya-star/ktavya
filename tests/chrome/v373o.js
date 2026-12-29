// פתיחה חוזרת של חיבור שכבר פתוח: עוברים ללשונית שלו (גם כשיש בה שינויים שלא נשמרו) בלי עותק נוסף.
// קובץ אחר שנוצר מאותו חיבור (מזהה זהה, שם קובץ אחר) – נפתח בלשונית משלו.
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')
const { openText } = await import('ky/src/io/fileops/open.js')
const { serializeTab } = await import('ky/src/io/storage.js')
const M = await import('ky/src/doc/model.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const o = {}
F.addTab(
  F.makeTab(S.nodes.doc.create(null, [S.nodes.paragraph.create({ id: 'a' }, S.text('תוכן'))]), M.newDocMeta('פתיחה'))
)
await w(200)
const text = JSON.stringify({ ...serializeTab(app.tab, app.view.state), docId: 'd-reopen' })
await openText(text, 'חיבור.ktav')
await w(300)
const first = app.tab
const count = app.tabs.length
app.view.dispatch(app.view.state.tr.insertText('שינוי ', 1))
F.markChanged?.()
F.addTab(
  F.makeTab(S.nodes.doc.create(null, [S.nodes.paragraph.create({ id: 'b' }, S.text('אחר'))]), M.newDocMeta('אחר'))
)
await w(200)
await openText(text, 'חיבור.ktav')
await w(300)
o.sameTab = app.tab === first && app.tabs.length === count + 1
o.keptEdit = app.view.state.doc.textContent.includes('שינוי')
await openText(text, 'חיבור - עותק.ktav')
await w(300)
o.copyOwnTab = app.tab !== first && app.tabs.length === count + 2
return o
