// בדיקות מסלולי קובץ וסיור מול המודולים שבבנייה. תחליף DOM קטן לבדיקת המצבים והמיקוד בלבד.
const assert = require('node:assert/strict')
const { buildModules } = require('./build-modules.cjs')

class Element {
  constructor(tag) {
    this.tag = tag
    this.className = ''
    this.classList = { toggle() {}, contains: () => false }
    this.nodeType = 1
    this.children = []
    this.style = {}
    this.dataset = {}
    this.isConnected = true
    this.offsetParent = true
    this.offsetWidth = 320
    this.offsetHeight = 150
  }
  setAttribute(k, value) {
    if (k === 'data-cmd') this.dataset.cmd = value
    this[k] = value
  }
  append(...items) {
    items.forEach(x => (x.parent = this))
    this.children.push(...items)
  }
  replaceChildren(...items) {
    this.children = []
    this.append(...items)
  }
  after(other) {
    this.parent.children.splice(this.parent.children.indexOf(this) + 1, 0, other)
  }
  remove() {
    this.isConnected = false
    this.parent.children = this.parent.children.filter(x => x !== this)
  }
  getClientRects() {
    return [this.getBoundingClientRect()]
  }
  getBoundingClientRect() {
    return { top: 10, left: 10, bottom: 50, right: 110, height: 40, width: 100 }
  }
  addEventListener(name, fn) {
    this[name] = fn
  }
  removeEventListener(name) {
    delete this[name]
  }
  focus() {
    document.activeElement = this
  }
  contains(node) {
    return this === node || this.children.some(x => x.contains(node))
  }
  querySelectorAll(sel) {
    const matches = x =>
      x.tag === sel ||
      (sel === '[data-cmd]' && x.dataset.cmd) ||
      (sel.startsWith('.') && x.className.split(' ').includes(sel.slice(1)))
    return this.children.flatMap(x => [...(matches(x) ? [x] : []), ...x.querySelectorAll(sel)])
  }
  querySelector(sel) {
    return this.querySelectorAll(sel)[0]
  }
}
async function run() {
  const { module: load } = await buildModules()
  const { userPrefs } = await load('ctx/prefs')
  const { docState } = await load('ctx/doc')
  const { services } = await load('ctx/services')
  const { store } = await load('io/storage')
  const { startTour } = await load('ui/shell/whatsnew')
  const { AlertBar } = await load('ui/shell/alertbar')
  const { openBackstage } = await load('ui/shell/backstage')
  const { RIBBON } = await load('ui/shell/ribbon/tabs')
  const { libraryDialog } = await load('ui/dialogs/versions')
  const { WordBar } = await load('ui/shell/wordbar')
  global.HTMLElement = Element
  global.innerWidth = 1366
  global.innerHeight = 768
  const body = new Element('body')
  const editor = new Element('editor')
  const targets = ['.ribbon-tabs', '.ky-doc, .paper', '.rtab[title*="F2"], .tb-search']
  global.document = Object.assign(new Element('document'), {
    body,
    head: new Element('head'),
    activeElement: editor,
    createElement: tag => new Element(tag),
    createTextNode: textContent => Object.assign(new Element('text'), { textContent }),
    querySelector: sel => body.querySelector(sel),
    querySelectorAll: sel => (targets.includes(sel) ? [editor] : body.querySelectorAll(sel))
  })
  const tab = { docId: 'a', meta: {} }
  docState.tabs = [tab]
  docState.tab = tab
  userPrefs.savePrefs = () => {}
  // This fixture covers the classic file panel. v379b covers the new backstage.
  userPrefs.prefs = { familiarUi: false, ribbon: { hidden: ['print_booklet'] } }

  startTour()
  const tour = body.querySelector('.tour')
  const step = () => tour.querySelector('.tour-n').children[0].textContent
  assert.equal(step(), '1 / 3')
  tour.querySelector('.pri').click()
  assert.equal(document.activeElement, tour.querySelector('.pri'))
  assert.equal(step(), '2 / 3')
  tour.querySelector('button').click()
  assert.equal(step(), '1 / 3')
  tour.keydown({ key: 'Escape', preventDefault() {}, stopPropagation() {} })
  assert.equal(document.activeElement, editor)

  const bar = new AlertBar()
  bar.show('save:a', 'save')
  bar.show('draft:a', 'draft')
  bar.show('backup:a', 'backup')
  bar.show('other', 'different tab', [], { tab: {} })
  const messages = () => bar.el.querySelectorAll('.ab-msg').map(n => n.children[0].textContent)
  assert.deepEqual(messages(), ['save', 'draft'])
  bar.el.querySelector('.ab-more').click()
  assert.deepEqual(messages(), ['save', 'draft', 'backup'])

  const file = RIBBON.find(t => t.id === 'file')
  openBackstage(file, () => {})
  const panel = body.querySelector('.backstage')
  const ids = el => el.querySelectorAll('[data-cmd]').map(b => b.dataset.cmd)
  const sections = panel.querySelectorAll('.bs-grid').filter(g => g.role === 'group')
  assert.equal(sections.length, 2)
  assert(ids(sections[0]).includes('print') && !ids(panel).includes('print_booklet'))
  assert(ids(sections[1]).includes('export_docx'))
  const buttons = panel.querySelectorAll('button')
  buttons.at(-1).focus()
  document.keydown({ key: 'Tab', preventDefault() {} })
  assert.equal(document.activeElement, buttons[0])
  panel.querySelector('.bs-back').click()

  assert.match(new WordBar().el.querySelector('.wb-convert').title, /יחליף את לשונית/)
  store.allDrafts = async () => [{ docId: 'b', title: 'test' }]
  services.file = { openDraft: async () => {} }
  await libraryDialog()
  const open = body.querySelector('.tbl').querySelector('button')
  await open.click()
  assert(body.querySelector('.dlg'))
  services.file.openDraft = async docId => {
    docState.tab = { docId, meta: {} }
  }
  await open.click()
  assert(!body.querySelector('.dlg'))

  userPrefs.prefs.uxFiles = false
  docState.tab = tab
  bar.draw()
  assert.deepEqual(messages(), ['draft', 'backup'])
  openBackstage(file, () => {})
  const legacy = body.querySelector('.backstage')
  assert.deepEqual(ids(legacy), ids(panel))
  assert(!legacy.querySelectorAll('.bs-grid').some(g => g.role === 'group'))
  legacy.querySelector('.bs-back').click()
  await libraryDialog()
  await body.querySelector('.tbl').querySelector('button').click()
  assert(body.querySelector('.dlg'))
  body.querySelector('.dlg-x').click()
  console.log('UX files: tour, focus, alerts, backstage, Word, drafts, legacy')
}
run().catch(e => {
  console.error(e)
  process.exitCode = 1
})
