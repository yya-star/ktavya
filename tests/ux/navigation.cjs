const assert = require('node:assert/strict')
const { buildModules } = require('./build-modules.cjs')

// Minimal controls to exercise the real palette filter, keyboard and reveal handlers.
// Rendering, native focus and ribbon fit belong to the companion Chrome test.
function paletteControls() {
  const controls = []
  document.createElement = tag => {
    const node = {
      tag,
      nodeType: 1,
      children: [],
      attrs: {},
      style: {},
      handlers: {},
      value: '',
      setAttribute(key, value) {
        this.attrs[key] = value
      },
      removeAttribute(key) {
        delete this.attrs[key]
      },
      addEventListener(key, fn) {
        this.handlers[key] = fn
      },
      append(...nodes) {
        this.children.push(...nodes)
      },
      set innerHTML(value) {
        if (!value) this.children = []
      },
      focus() {},
      remove() {},
      querySelector() {
        return null
      }
    }
    controls.push(node)
    return node
  }
  document.createTextNode = textContent => ({ nodeType: 3, textContent })
  document.body = document.createElement('body')
  return controls
}

async function run() {
  const { module: load } = await buildModules()
  const { PREF_DEFAULTS } = await load('io/storage')
  const { userPrefs } = await load('ctx/prefs')
  const { docState } = await load('ctx/doc')
  const { events } = await load('ctx/events')
  const { newDocMeta } = await load('doc/model')
  const { visibleTabs, custom } = await load('ui/shell/ribbon/custom')
  const { commandPaths } = await load('ui/shell/ribbon/paths')
  const { openPalette } = await load('ui/shell/palette')
  const prefs = (userPrefs.prefs = structuredClone(PREF_DEFAULTS))
  const meta = newDocMeta()
  docState.tab = { meta }
  const paths = () => commandPaths(visibleTabs(), prefs)
  const labels = () => visibleTabs().map(t => t.name)
  const legacy = new Map()
  prefs.visualPlaces = false
  for (const mode of ['previous', 'studio']) {
    prefs.ribbonArrangement = mode
    prefs.uxNavigation = false
    legacy.set(mode, paths())
    assert.equal(labels().length, mode === 'studio' ? 9 : 11)
    assert.match(paths().get('link_remove')[0].label, /מפתח/)
    prefs.uxNavigation = true
    assert.deepEqual([...paths().keys()].sort(), [...legacy.get(mode).keys()].sort())
    assert.equal(paths().get('link_remove')[0].label, 'הוספה › קישורים')
    assert.equal(labels().length, mode === 'studio' ? 9 : 10)
    prefs.uxNavigation = false
    assert.deepEqual(paths(), legacy.get(mode))
  }
  prefs.ribbonArrangement = 'previous'
  prefs.uxNavigation = true
  prefs.visualPlaces = true
  assert.deepEqual(labels(), [
    'קובץ', 'בית', 'הוספה', 'פריסה', 'הפניות', 'סקירה', 'תצוגה', 'עזרה', 'הערות', 'עיצוב תורני', 'עימוד הספר'
  ])
  prefs.familiarUi = false
  assert.deepEqual(labels(), [
    'קובץ',
    'בית',
    'הוספה',
    'מבנה ועיצוב',
    'ביאורים',
    'פריסה',
    'עימוד ספר',
    'הפניות',
    'סקירה',
    'תצוגה'
  ])
  const gated = () => [...paths().values()].filter(ps => ps.every(p => p.hint))
  assert.equal(gated().length, 35)
  for (const [kind, count] of [
    ['table', 24],
    ['image', 6]
  ]) {
    docState.view = { state: { selection: { empty: true, node: { type: { name: kind } } } } }
    assert.equal(gated().length, 35 - count)
  }
  docState.view = { state: { selection: { empty: false } } }
  assert.equal(gated().length, 30)
  docState.view = null
  const c = custom()
  c.tabs.headings = { name: 'כותרות שלי' }
  c.groups.hd_num = { tab: 'home' }
  c.labels.link_remove = { name: 'בטל הפניה אישית' }
  c.menus['i_refs/מפתח'] = { name: 'מערכת הקישורים שלי' }
  const saved = structuredClone(c)
  assert.ok(labels().includes('כותרות שלי'))
  assert.ok(
    visibleTabs()
      .find(t => t.id === 'home')
      .groups.some(g => g.id === 'hd_num')
  )
  assert.match(paths().get('link_remove')[0].label, /מערכת הקישורים שלי/)
  assert.deepEqual(c, saved)
  const foot = meta.systems.find(s => s.role === 'foot')
  foot.key = 'Mod-s'
  prefs.keys = { query: 'Mod-Alt-f' }
  meta.systems.push({ id: 'inside', nestedOnly: true, name: 'ביאור פנימי' })
  const controls = paletteControls()
  openPalette()
  const input = controls.find(n => n.tag === 'input')
  const list = controls.find(n => n.className === 'pl-list')
  const search = text => {
    input.value = text
    input.handlers.input()
    return list.children.map(n => n.attrs['data-result'])
  }
  for (const [q, id] of [
    ['מחיקת קישור', 'link_remove'],
    ['בטל הפניה אישית', 'link_remove'],
    ['הסרת קישור', 'link_remove'],
    ['הערה בתוך הערה', 'note_nested'],
    ['הערת מגיה', 'comment_add'],
    ['2 טורים', 'cols_2'],
    ['הערת שוליים', 'note:' + foot.id],
    ['Ctrl+S', 'save'],
    ['Ctrl+Alt+F', 'query']
  ])
    assert.equal(search(q)[0], id, q)
  assert.ok(!search('ביאור פנימי').includes('note:inside'))
  assert.ok(!search('מחיקת קישור').includes('note_delete'))
  let reveal
  events.on('reveal-command', p => {
    reveal = p
  })
  const show = () => input.handlers.keydown({ key: 'Enter', altKey: true, preventDefault() {} })
  search('שני טורים')
  show()
  assert.equal(reveal, undefined)
  assert.match(controls.find(n => n.className === 'ux-context' && n.tag === 'div').textContent, /לסמן טקסט/)
  search('הערת שוליים')
  show()
  assert.equal(reveal.group, 'n_add')
  console.log('UX navigation: both layouts, rollback, custom labels, all 35 conditional routes, F2 and dynamic notes')
}
run().catch(e => {
  console.error(e)
  process.exitCode = 1
})
