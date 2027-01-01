// טיוטות: בהקלדה רצופה לפי ההגדרה, וגם בהפסקה ובמעבר לחלון אחר; והמתג "שמירה אוטומטית" שבשורת הכותרת
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')
const { store, serializeTab } = await import('ky/src/io/storage.js')
const { tabJSONLater } = await import('ky/src/io/fileops/draftjson.js')
const { example } = await import('ky/src/doc/examples.js')
const wait = ms => new Promise(r => setTimeout(r, ms))
const until = async (ok, ms = 5000) => {
  for (const end = performance.now() + ms; performance.now() < end; await wait(20)) if (ok()) return true
  return false
}
const out = {}
// מגביר את קצב הזמן: "דקה" של הטיוטות
const timing = F.draftTiming,
  was = { ...timing },
  putDraft = store.putDraft
let saves = 0
store.putDraft = function (rec) {
  saves++
  return putDraft.call(this, rec)
}
const type = text => app.view.dispatch(app.view.state.tr.insertText(text, app.view.state.doc.content.size - 1))
const button = document.querySelector('.titlebar .autosave')
const isOn = () => button.getAttribute('aria-checked') === 'true'
try {
  out.defaults = [app.prefs.draftMin, app.prefs.autosaveMin]

  // הכתיבה בחלקים זהה לכתיבה הרגילה, בטיוטה ובקובץ
  const e = example('writing')
  F.addTab(F.makeTab(e.doc, e.meta))
  const same = async indent => {
    const clean = s => s.replace(/"saved": ?"[^"]*"/, '')
    const state = app.view.state
    return (
      clean(await tabJSONLater(app.tab, state, indent)) ===
      clean(JSON.stringify(serializeTab(app.tab, state), null, indent))
    )
  }
  out.sameDraft = await same(0)
  out.sameFile = await same(1)

  // חיבור שעוד לא נשמרה לו טיוטה: היא נשמרת גם באמצע הקלדה רצופה, בלי לחכות לזמן שבהגדרה
  await F.newDoc('plain')
  const tab = app.tab
  await F.saveDraft(tab)
  timing.firstTyping = 300
  tab.lastDraftSave = null
  saves = 0
  for (let n = 0; n < 20; n++, await wait(40)) type('א')
  out.first = saves === 1
  await F.saveDraft(tab)
  type('א')
  await F.saveDraft(tab)

  // הקלדה רצופה: לא נשמרת טיוטה בכל רגע, אלא כשעובר הזמן שבהגדרה
  const typeFor = async ms => {
    saves = 0
    for (const end = performance.now() + ms; performance.now() < end; await wait(40)) type('ב')
    return saves
  }
  timing.pause = 60000
  timing.minute = 400
  app.prefs.draftMin = 10
  F.restartDraftTimers()
  out.tenMinutes = await typeFor(1500)
  out.status = document.querySelector('.savestate').textContent.includes('לא נשמר לקובץ')
  app.prefs.draftMin = 1
  F.restartDraftTimers()
  out.everyMinute = (await typeFor(1500)) >= 2
  app.prefs.draftMin = 10

  // הפסקה
  await F.saveDraft(tab)
  timing.pause = 200
  saves = 0
  type('ג')
  out.pause = (await until(() => saves === 1)) && (await until(() => !tab.draftDirty))

  // מעבר לחלון אחר, והקלדה בזמן השמירה לא הולכת לאיבוד
  timing.pause = 60000
  saves = 0
  type('דדד')
  window.dispatchEvent(new Event('blur'))
  type('ההה')
  out.blur = await until(() => saves === 1)
  await wait(100)
  out.stillDirty = tab.draftDirty
  out.snapshot = [(await store.getDraft(tab.docId)).json].map(j => j.includes('דדד') && !j.includes('ההה'))[0]

  // המתג: חיבור בלי קובץ – קודם בוחרים קובץ
  const files = {}
  const handle = name => ({
    kind: 'file',
    name,
    isSameEntry: async o => o?.name === name,
    getFile: async () => new File([files[name] || ''], name),
    createWritable: async () => {
      let data = ''
      return {
        write: async d => (data = d instanceof Blob ? await d.text() : d),
        close: async () => (files[name] = data),
        abort: async () => {}
      }
    },
    queryPermission: async () => 'granted',
    requestPermission: async () => 'granted'
  })
  let cancel = true
  window.showSaveFilePicker = async () => {
    if (cancel) throw new DOMException('', 'AbortError')
    return handle('מתג.ktav')
  }
  app.prefs.autosaveMin = 0
  button.click()
  await wait(300)
  out.cancelled = [isOn(), app.prefs.autosaveMin]
  cancel = false
  button.click()
  await until(isOn)
  out.turnedOn = [isOn(), app.prefs.autosaveMin, !!files['מתג.ktav']]
  type('שינוי')
  await F.autoSaveAll()
  out.written = files['מתג.ktav'].includes('שינוי') && !tab.dirty

  // כיבוי והדלקה: הזמן שנבחר נשמר, וההדלקה שומרת מיד
  app.prefs.autosaveMin = 1
  button.click()
  out.turnedOff = [isOn(), app.prefs.autosaveMin]
  type('מיד')
  button.click()
  out.onAgain = (await until(() => files['מתג.ktav'].includes('מיד'))) && app.prefs.autosaveMin

  // קובץ שהשתנה במקום אחר לא נדרס
  await until(() => !F.saving.has(tab))
  files['מתג.ktav'] = files['מתג.ktav'].replace('מיד', 'אחר')
  type('עוד')
  await F.autoSaveAll()
  out.notOverwritten = files['מתג.ktav'].includes('אחר') && !files['מתג.ktav'].includes('עוד') && tab.dirty
  return out
} finally {
  store.putDraft = putDraft
  Object.assign(timing, was)
}
