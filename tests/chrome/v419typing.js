// הקלדה רצופה, בלי הפסקה שמספיקה לשמירה הרגילה: הטיוטה נשמרת באמצע, ומתוכה נוצר גם גיבוי אוטומטי
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')
const { store } = await import('ky/src/io/storage.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const wait = ms => new Promise(r => setTimeout(r, ms))
// זמנים קצרים במקום חצי דקה ועשר דקות
Object.assign(F.draftTiming, { pause: 1200, minute: 350 })
const doc = S.nodes.doc.create(null, [S.nodes.paragraph.create({ id: 'p' }, S.text('המחבר'))])
F.addTab(F.makeTab(doc, newDocMeta('בדיקה')))
await wait(1500)
const tab = app.tab,
  start = performance.now(),
  saves = [],
  putDraft = store.putDraft
tab.lastAutoVersion = 0 // עבר זמן מאז הגיבוי הקודם
store.putDraft = function (rec) {
  saves.push({ at: performance.now() - start, typed: (rec.json.match(/ב/g) || []).length })
  return putDraft.call(this, rec)
}
try {
  let gap = 0
  for (let last = start; performance.now() - start < 6000;) {
    app.view.dispatch(app.view.state.tr.insertText('ב', app.view.state.doc.content.size - 1))
    await wait(150)
    gap = Math.max(gap, performance.now() - last)
    last = performance.now()
  }
  const during = saves.filter(s => s.at < 6000),
    versions = await store.versionIndex(tab.docId)
  return {
    neverPaused: gap < 1200,
    savedWhileTyping: during.length > 0 && during[0].at < 5000,
    withWhatWasTyped: during[0]?.typed > 5,
    backup: versions.filter(v => v.kind === 'auto').length
  }
} finally {
  store.putDraft = putDraft
}
