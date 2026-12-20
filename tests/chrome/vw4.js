// רושם – ניסוי Word: חיבור חדש נשמר כקובץ Word (העדפה saveFormat, ברירת המחדל במזלג 'docx'); שמירה נוספת חוזרת
// לאותו קובץ בלי לשאול; הקובץ נפתח בחזרה ישר כחיבור (לא "מצב Word"), עם כל הביאורים והעיצוב.
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')
const { openFile } = await import('ky/src/io/fileops/open.js')
const { example } = await import('ky/src/doc/examples.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const e = example('writing')
const tab = F.makeTab(e.doc, e.meta)
F.addTab(tab)
await w(300)
app.view.dispatch(app.view.state.tr.insertText(' תוספת', 2))
await w(50)
// קובץ מדומה: השמירה קוראת אותו חזרה לאימות, ולכן getFile מחזיר את מה שנכתב
let bytes = new Uint8Array(),
  picks = 0,
  stamp = 1
const handle = {
  name: '',
  getFile: async () => new File([bytes], handle.name, { lastModified: stamp }),
  createWritable: async () => ({
    write: async d => {
      bytes = new Uint8Array(await new Response(d).arrayBuffer())
      stamp++
    },
    close: async () => {}
  })
}
window.showSaveFilePicker = async o => {
  picks++
  handle.name = o?.suggestedName || 'x'
  return handle
}
const o = { pref: app.prefs.saveFormat }
o.first = await F.save()
o.name = handle.name
o.zip = bytes[0] === 0x50 && bytes[1] === 0x4b
o.tab = { fileName: tab.fileName, dirty: tab.dirty, word: !!tab.meta.word }
app.view.dispatch(app.view.state.tr.insertText(' שוב', 2))
await w(50)
o.second = await F.save()
o.picks = picks
o.dirtyAfter = tab.dirty
// פתיחה חזרה (בלי ידית – לשונית חדשה)
const before = docState => {
  let notes = 0,
    paras = 0
  docState.descendants(n => {
    if (n.type.name === 'note') notes++
    if (n.type.name === 'paragraph') paras++
    return true
  })
  return { notes, paras, text: docState.textContent.slice(0, 30) }
}
o.saved = before(tab.state.doc)
const opened = await openFile(new File([bytes], handle.name))
await w(300)
o.opened = opened
  ? {
      ...before(opened.state.doc),
      word: !!opened.meta.word,
      fileName: opened.fileName,
      dialog: !!document.querySelector('dialog[open] .dlg-head')
    }
  : null
return o
