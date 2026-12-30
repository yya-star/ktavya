// Exercise the built palette without a browser. Model row heights explicitly so that
// a prepend must compensate for the inserted rows and preserve the first visible item.
const assert = require('node:assert/strict')
const { buildModules } = require('./build-modules.cjs')

function controls() {
  const nodes = []
  document.createElement = tag => {
    const node = {
      nodeType: 1, tag, children: [], attrs: {}, handlers: {}, style: {}, value: '',
      clientHeight: 320, scrollTop: 0,
      get firstElementChild() { return this.children[0] },
      get scrollHeight() { return this.children.length * 40 },
      getBoundingClientRect() { return { top: this.parent.children.indexOf(this) * 40 - this.parent.scrollTop } },
      setAttribute(k, v) { this.attrs[k] = v },
      removeAttribute(k) { delete this.attrs[k] },
      addEventListener(k, fn) { this.handlers[k] = fn },
      set innerHTML(v) { if (!v) this.children = [] },
      append(...items) { for (const item of items) item.parent = this; this.children.push(...items) },
      prepend(...items) { for (const item of items) item.parent = this; this.children.unshift(...items) },
      querySelector() { return null },
      remove() {},
      focus() {}
    }
    nodes.push(node)
    return node
  }
  document.createTextNode = textContent => ({ nodeType: 3, textContent })
  document.body = document.createElement('body')
  return { find: c => nodes.find(n => n.className === c), nodes }
}

async function run() {
  const { module: load } = await buildModules()
  const { PREF_DEFAULTS } = await load('io/storage')
  const { userPrefs } = await load('ctx/prefs')
  const { docState } = await load('ctx/doc')
  const { newDocMeta } = await load('doc/model')
  const { openPalette } = await load('ui/shell/palette')
  docState.tab = { meta: newDocMeta() }
  const prefs = userPrefs.prefs = structuredClone(PREF_DEFAULTS)
  const open = (visualCommands, uxNavigation) => {
    Object.assign(prefs, { visualCommands, uxNavigation })
    const { find, nodes } = controls()
    openPalette()
    return { list: find('pl-list'), input: nodes.find(n => n.tag === 'input'),
      details: find('pl-details'), count: parseInt(find('pl-count').textContent, 10) }
  }
  const { list, input, count, details } = open(true, true)
  assert.ok(count > 160 && details)
  assert.equal(list.children.length, 80)
  const first = list.firstElementChild
  for (let i = 80; i < count; i += 80) {
    list.scrollTop = list.scrollHeight - list.clientHeight
    const before = list.scrollTop
    list.handlers.scroll()
    assert.equal(list.children.length, Math.min(i + 80, count))
    assert.equal(list.scrollTop, before)
    assert.equal(list.firstElementChild, first)
  }
  assert.equal(input.attrs['aria-activedescendant'], 'command-0')
  assert.equal(list.children[80].attrs.id, 'command-80')
  const last = list.children.at(-1).attrs.id
  assert.equal(last, 'command-' + (count - 1))
  input.handlers.keydown({ key: 'End', ctrlKey: true, preventDefault() {} })
  assert.equal(input.attrs['aria-activedescendant'], last)
  assert.equal(list.children.length, 80)
  list.scrollTop = 0
  const anchor = list.firstElementChild
  list.handlers.scroll()
  assert.equal(anchor.getBoundingClientRect().top, 0)
  assert.equal(input.attrs['aria-activedescendant'], last)
  input.value = 'מחיקת קישור'
  input.handlers.input()
  assert.equal(list.firstElementChild.attrs['data-result'], 'link_remove')
  assert.ok(details.children.some(n => n.className === 'pl-paths'))
  input.value = 'zzzzzzzzzzzzzzzzzzz'
  input.handlers.input()
  assert.equal(details.children.length, 0)
  assert.equal(list.firstElementChild.className, 'pl-empty')
  const legacy = open(false, true)
  assert.equal(legacy.details, undefined)
  assert.equal(legacy.list.handlers.scroll, undefined)
  assert.equal(legacy.list.children.length, 80)
  const classic = open(true, false)
  assert.equal(classic.details, undefined)
  assert.ok(classic.list.handlers.scroll)
  console.log('Visual commands: 80-row batches, scroll anchor, selection, filter, independent rollback')
}
run().catch(e => {
  console.error(e)
  process.exitCode = 1
})
