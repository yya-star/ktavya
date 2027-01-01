// עלון הוא סוג מסמך: לשונית "עלון" והכלים שלה רק בעלון, "עלון או מודעה…" בקובץ › חדש גם כשהמודול כבוי,
// ושמירה כקובץ ‎.alon. עלון ישן בקובץ ‎.ktav נשאר בו בשמירה רגילה
const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const { commands } = await import('ky/src/commands.js')
const { setModule } = await import('ky/src/app/modules.js')
const { newLeaflet } = await import('ky/src/leaflet/model.js')
const { openLeaflet } = await import('ky/src/ui/leaflet/newdoc.js')
const { saveCurrent } = await import('ky/src/io/fileops/save.js')
const { openFile } = await import('ky/src/io/fileops/open.js')
const { saveTypeDialog } = await import('ky/src/ui/dialogs/savetype.js')
const { READABLE } = await import('ky/src/io/fileops/foreign.js')
const S = await import('ky/src/io/storage.js')
const F = app.file
const o = { errors0: app.errors.length }
const modules = app.prefs.modules
const savePicker = window.showSaveFilePicker
const ui = () => ({
  tab: [...document.querySelectorAll('.rtab')].some(t => t.textContent.includes('עלון')),
  tools: !!commands.get('ly_text'),
  create: !!commands.get('new_leaflet')
})
// קובץ בזיכרון, כמו ידית של הדפדפן
const mem = (name, text = '') => ({
  name,
  text,
  async getFile() {
    return new File([this.text], this.name, { lastModified: 1 })
  },
  async createWritable() {
    const parts = []
    return {
      write: async x => parts.push(typeof x === 'string' ? x : await new Blob([x]).text()),
      close: async () => {
        this.text = parts.join('')
      },
      abort: async () => {}
    }
  },
  async isSameEntry(other) {
    return other === this
  }
})
const asked = []
let target = null
window.showSaveFilePicker = async opts => {
  asked.push([opts.suggestedName, Object.values(opts.types[0].accept)[0].join()])
  target = mem(opts.suggestedName)
  return target
}
const last = () => asked.at(-1)
const type = text => app.view.dispatch(app.view.state.tr.insertText(text, 1))
try {
  // ---- מה מוצג בחיבור רגיל, במודול דולק וכבוי ----
  setModule('leaflet', true)
  await w(300)
  o.book = ui()
  setModule('leaflet', false)
  await w(300)
  o.bookOff = ui()
  ;[...document.querySelectorAll('.rtab')].find(t => t.textContent.trim() === 'קובץ').click()
  await w(200)
  const button = document.querySelector('[data-new=leaflet]')
  o.inNew = button?.textContent
  button?.click()
  await w(300)
  const dialog = [...document.querySelectorAll('.dlg')].at(-1)
  o.kinds = [...dialog.querySelectorAll('.newdoc-cats [role=tab]')].map(b => [b.textContent, b.ariaSelected])
  dialog.querySelector('.newdoc-card').click()
  await w(500)
  // ---- עלון חדש: הלשונית והכלים, גם כשהמודול כבוי ----
  o.leaflet = [!!app.meta.leaflet, ui(), app.prefs.ribbonTab]
  saveTypeDialog()
  o.saveTypes = [...document.querySelectorAll('.save-types [data-type]')].map(b => b.dataset.type)
  ;[...document.querySelectorAll('.dlg')]
    .at(-1)
    .dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
  await w(200)
  // ---- שמירה ראשונה, שמירה אוטומטית, ופתיחה חוזרת ----
  type('ראשון ')
  const tab = app.tab
  o.saved = [await saveCurrent(tab), last()[1], /\.alon$/.test(last()[0]), /\.alon$/.test(tab.fileName)]
  const file = target
  type('שני ')
  o.auto = [await saveCurrent(tab, { quiet: true }), file.text.includes('שני '), asked.length]
  await saveCurrent(tab, { as: true, copy: true })
  o.copy = / - עותק\.alon$/.test(last()[0])
  await F.closeTab(tab, { force: true })
  await w(200)
  o.closed = ui()
  await openFile(await file.getFile(), file)
  await w(300)
  o.reopened = [
    !!app.meta.leaflet,
    app.tab.fileName === file.name,
    app.view.state.doc.textContent.startsWith('שני ראשון')
  ]
  // ---- עלון ישן מקובץ ‎.ktav: נפתח ונשמר במקומו, ורק "שמירה בשם" מציעה ‎.alon ----
  const old = newLeaflet('blank', 'ישן')
  const oldTab = F.makeTab(old.doc, old.meta)
  const ktav = mem('ישן.ktav', JSON.stringify(S.serializeTab(oldTab)))
  await openFile(await ktav.getFile(), ktav)
  await w(300)
  type('עריכה ')
  const count = asked.length
  o.old = [
    !!app.meta.leaflet,
    await saveCurrent(app.tab),
    app.tab.fileName,
    ktav.text.includes('עריכה'),
    asked.length === count
  ]
  await saveCurrent(app.tab, { as: true })
  o.oldAs = last()
  // ---- חיבור רגיל נשאר ‎.ktav ----
  await F.newDoc()
  await w(300)
  type('חיבור ')
  await saveCurrent(app.tab)
  o.bookSave = last()[1]
  o.readable = READABLE.includes('.alon')
  openLeaflet('blank')
  await w(200)
  F.switchTab(app.tabs.find(t => !t.meta.leaflet))
  await w(300)
  o.back = [ui(), app.prefs.ribbonTab === 'leaflet']
} finally {
  window.showSaveFilePicker = savePicker
  app.prefs.modules = modules
}
o.errors = app.errors.length - o.errors0
delete o.errors0
return o
