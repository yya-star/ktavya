const assert = require('node:assert/strict')
const { buildModules } = require('./build-modules.cjs')

async function run() {
  const { module: load } = await buildModules()
  const { checkPrefs, PREF_DEFAULTS } = await load('io/storage')
  const keys = ['uxSettings', 'uxNotes', 'uxPrint', 'uxNavigation', 'uxFiles', 'uxReferences']
  for (const key of keys) {
    assert.equal(PREF_DEFAULTS[key], true)
    assert.equal(checkPrefs({}).prefs[key], true)
    const options = checkPrefs({ [key]: false, keys: { save: 'Mod-Shift-s' } })
    assert.equal(options.prefs[key], false)
    assert.equal(options.prefs.keys.save, 'Mod-Shift-s')
    assert.ok(keys.filter(k => k !== key).every(k => options.prefs[k] === true))
    const invalid = checkPrefs({ [key]: 'off' })
    assert.equal(invalid.prefs[key], true)
    assert.ok(invalid.fixed.includes(key))
  }
  console.log('UX preferences: 6 independent defaults, explicit opt-out, malformed-value recovery')
}
run().catch(e => {
  console.error(e)
  process.exitCode = 1
})
