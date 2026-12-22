// node --experimental-vm-modules tests/ux/settings.cjs
const assert = require('node:assert/strict')
const { buildModules } = require('./build-modules.cjs')

// שדות הטופס נבנים דרך el, אין צורך במנוע פריסה כדי לבדוק את סדרם ואת התגיות.
class Field {
  constructor(tag) {
    this.tag = tag
    this.nodeType = 1
    this.children = []
    this.style = {}
  }
  append(...nodes) {
    this.children.push(...nodes)
  }
  addEventListener() {}
  setAttribute(key, value) {
    this[key] = value
  }
  matches() {
    return false
  }
  querySelector() {
    return null
  }
  get textContent() {
    return this.children.map(n => n.textContent).join('')
  }
}

async function run() {
  const { module: load } = await buildModules()
  const { newDocMeta, switchTemplate } = await load('doc/model')
  const { docState } = await load('ctx/doc')
  const { userPrefs } = await load('ctx/prefs')
  const { def } = await load('commands/registry')
  const { settingsRollback, settingsCommands } = await load('ui/dialogs/settings')
  const { tWrite } = await load('ui/dialogs/settings/write')
  const meta = newDocMeta()
  docState.tab = { meta }
  userPrefs.prefs = { noteOpen: 'line' }

  switchTemplate(meta, 'regular')
  meta.layout.page.top = 23
  switchTemplate(meta, 'mb')
  const before = JSON.stringify(meta.layouts)
  const cancel = settingsRollback(meta, true)
  switchTemplate(meta, 'regular')
  meta.layout.page.top = 49
  switchTemplate(meta, 'mb')
  assert.notEqual(JSON.stringify(meta.layouts), before)
  cancel()
  assert.equal(JSON.stringify(meta.layouts), before)
  switchTemplate(meta, 'regular')
  assert.equal(meta.layout.page.top, 23)
  delete meta.layouts
  const cancelOlderFile = settingsRollback(meta, true)
  switchTemplate(meta, 'mb')
  cancelOlderFile()
  assert.equal('layouts' in meta, false)

  const calls = []
  def('ux-check', 'שמירת דוגמה', 'קובץ', () => calls.push('run'))
  const open = (...args) => calls.push(args)
  const close = () => calls.push('close')
  const hits = settingsCommands('קיצור שְׁמִירַת דוגמה', true, open, close)
  assert.equal(hits.length, 1)
  hits[0].select()
  assert.deepEqual(calls, [['keys', { shortcut: 'ux-check' }]])

  // גם במצב ההפעלה הישן, פקודה חסומה ב־Word אינה עוקפת את בדיקות התאימות.
  const { services } = await load('ctx/services')
  meta.word = {}
  def('systems_settings', 'הגדרת מערכות הערות', 'הערות', () => calls.push('run'))
  services.toast = message => calls.push(message)
  settingsCommands('הגדרת מערכות הערות', false, open, close)[0].select()
  await new Promise(resolve => setTimeout(resolve, 0))
  assert.equal(calls[1], 'close')
  assert.match(calls[2], /אינה זמינה במסמך Word/)
  assert.ok(!calls.includes('run'))
  delete meta.word

  global.document.createElement = tag => new Field(tag)
  global.document.createTextNode = textContent => ({ nodeType: 3, textContent })
  const sections = ux => {
    const root = new Field('div')
    tWrite(root, () => {}, { ux, meta, changed() {} })
    let title = ''
    const map = {}
    for (const n of root.children.at(-1).children) {
      if (n.tag === 'h4') title = n.textContent
      if (n.className === 'l') map[n.children[0].textContent] = [title, n.children[1]?.textContent]
    }
    return map
  }
  const previous = sections(false)
  const current = sections(true)
  assert.deepEqual(Object.keys(current).sort(), Object.keys(previous).sort())
  assert.equal(previous['הדפסה רגילה'][0], 'העתקה והדבקה')
  assert.equal(current['הדפסה רגילה'][0], 'הדפסה ובדיקה')
  assert.deepEqual(current['הדפסה'], ['הדפסה ובדיקה', 'העדפה אישית'])
  assert.deepEqual(current['ציון קיים באותה מילה'], ['ביאורים בזמן הכתיבה', 'נשמר בחיבור'])
  assert.equal(current['תוכן ביאור פנימי בדפי הכתיבה'][0], 'ביאורים בזמן הכתיבה')
  assert.equal(current['הדבקה מבחוץ'][0], 'העתקה והדבקה')
  meta.settings.printLayout = true
  assert.equal('הדפסה רגילה' in sections(true), false)
  console.log('UX settings: template rollback, shortcut search, grouping, scopes, print conditions, legacy order')
}

run().catch(e => {
  console.error(e)
  process.exitCode = 1
})
