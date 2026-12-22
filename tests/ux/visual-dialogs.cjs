const assert = require('node:assert/strict')
const { buildModules } = require('./build-modules.cjs')

async function run() {
  const { module: load } = await buildModules()
  const { revealStyleFilters } = await load('ui/styles/stylemanager')
  const { restoreSettingsPrefs } = await load('ui/dialogs/settings')
  const { userPrefs } = await load('ctx/prefs')
  const { services } = await load('ctx/services')
  const { VISUAL_FLAGS, syncVisualFlags } = await load('ui/shell/visual-flags')
  const original = { name: 'גוף החיבור', st: { font: 'David' }, used: true, group: 'para' }
  const search = { value: ' david ' }
  const only = { checked: true }
  assert.equal(revealStyleFilters(original, 'heading', search, only), 'all')
  assert.equal(search.value, ' david ')
  assert.equal(only.checked, true)
  search.value = 'כותרת'
  assert.equal(revealStyleFilters({ ...original, used: false }, 'para', search, only), 'para')
  assert.equal(search.value, '')
  assert.equal(only.checked, false)
  const states = new Map()
  const body = { classList: { toggle: (key, on) => states.set(key, on) } }
  let saves = 0
  userPrefs.savePrefs = () => saves++
  services.applyTheme = () => syncVisualFlags(body, userPrefs.prefs)
  for (const ux of [true, false]) {
    for (const [key, cls] of VISUAL_FLAGS) {
      userPrefs.prefs = { [key]: false }
      services.applyTheme()
      assert.equal(states.get(cls), false)
      restoreSettingsPrefs({}, ux)
      assert.equal(states.get(cls), true)
      assert.deepEqual(userPrefs.prefs, {})
      restoreSettingsPrefs({ [key]: false }, ux)
      assert.equal(states.get(cls), false)
    }
  }
  assert.equal(saves, 4 * VISUAL_FLAGS.length)
  console.log('Visual dialogs: filtered style reveal and independent theme rollback passed')
}
run().catch(e => {
  console.error(e)
  process.exitCode = 1
})
