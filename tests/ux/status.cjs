const assert = require('node:assert/strict')
const { buildModules } = require('./build-modules.cjs')

async function run() {
  const { module: load } = await buildModules()
  const { newDocMeta } = await load('doc/model')
  const { docState } = await load('ctx/doc')
  const { services } = await load('ctx/services')
  const { userPrefs } = await load('ctx/prefs')
  const { StatusBar } = await load('ui/shell/statusbar')
  const meta = newDocMeta()
  docState.tab = { meta }
  userPrefs.prefs = { uxNavigation: true, visualStatus: false }
  services.pageWrite = { active: true }
  const stub = { printSource: { setAttribute() {} }, pages: {}, pwPages: 4, bookPages: 5, live: { printed: {} }, syncPages: StatusBar.prototype.syncPages }
  const refresh = () => StatusBar.prototype.syncPrintSource.call(stub)
  meta.settings.printLayout = true
  meta.settings.plPaginate = 'basic'
  refresh()
  assert.equal(stub.printSource.textContent, 'להדפסה: עימוד בסיסי')
  assert.equal(stub.pages.textContent, '4 דפי כתיבה')
  delete meta.settings.plPaginate
  refresh()
  assert.equal(stub.printSource.textContent, 'להדפסה: דפי הכתיבה')
  meta.settings.printLayout = false
  meta.settings.printMode = 'current'
  refresh()
  assert.equal(stub.printSource.textContent, 'להדפסה: דפי הכתיבה')
  assert.equal(stub.pages.textContent, '4 דפי כתיבה')
  userPrefs.prefs.uxPrint = false
  refresh()
  assert.match(stub.printSource.title, /התצוגה המקדימה במצב הקודם/)
  userPrefs.prefs.uxPrint = true
  services.pageWrite.active = false
  refresh()
  assert.equal(stub.printSource.textContent, 'להדפסה: משנה ברורה')
  assert.equal(stub.pages.textContent, '5 עמודי עימוד')
  userPrefs.prefs.uxNavigation = false
  refresh()
  assert.equal(stub.printSource.hidden, true)
  assert.equal(stub.pages.textContent, '5 עמודים')
  userPrefs.prefs.uxNavigation = true
  meta.word = {}
  refresh()
  assert.equal(stub.printSource.hidden, true)
  delete meta.word
  userPrefs.prefs.visualStatus = true
  refresh()
  assert.equal(stub.pages.textContent, '5 עמודים')
  stub.bookPages = 1
  refresh()
  assert.equal(stub.pages.textContent, 'עמוד אחד')
  console.log('UX status: writing, basic, book, current, legacy, Word')
}
run().catch(e => {
  console.error(e)
  process.exitCode = 1
})
