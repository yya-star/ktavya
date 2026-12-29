const assert = require('node:assert/strict')
const { buildModules } = require('./build-modules.cjs')

async function run() {
  const { module: load } = await buildModules()
  const { PREF_DEFAULTS, checkPrefs } = await load('io/storage')
  const { VISUAL_FLAGS, syncVisualFlags } = await load('ui/shell/visual-flags')
  const keys = VISUAL_FLAGS.map(([key]) => key)
  assert.equal(keys.length, 18)
  for (const key of ['familiarUi', 'visualOffice', 'sideBars']) assert(keys.includes(key))
  assert.equal(new Set(keys).size, keys.length)
  const active = new Set(['theme-dark', 'ux-navigation', 'look-office'])
  const body = {
    classList: {
      toggle(name, on) {
        on ? active.add(name) : active.delete(name)
      }
    }
  }
  const defaults = checkPrefs({}).prefs
  syncVisualFlags(body, defaults)
  for (const [key, cls] of VISUAL_FLAGS) {
    assert.equal(PREF_DEFAULTS[key], true)
    assert.equal(defaults[key], true)
    assert(active.has(cls))
    const off = checkPrefs({ [key]: false, uxNavigation: false, theme: 'dark', keys: { save: 'Mod-Shift-s' } }).prefs
    assert.equal(off[key], false)
    assert.equal(off.uxNavigation, false)
    assert.equal(off.keys.save, 'Mod-Shift-s')
    assert(keys.filter(k => k !== key).every(k => off[k] === true))
    syncVisualFlags(body, off)
    assert(!active.has(cls))
    assert(VISUAL_FLAGS.filter(x => x[0] !== key).every(x => active.has(x[1])))
    assert(active.has('theme-dark') && active.has('ux-navigation'))
    const invalid = checkPrefs({ [key]: 'false' })
    assert.equal(invalid.prefs[key], true)
    assert(invalid.fixed.includes(key))
    syncVisualFlags(body, invalid.prefs)
    assert(active.has(cls))
  }
  syncVisualFlags(body, Object.fromEntries(keys.map(k => [k, false])))
  assert.deepEqual([...active].sort(), ['look-office', 'theme-dark', 'ux-navigation'])
  console.log('Visual preferences: 13 independent defaults, opt-out, DOM synchronization, invalid data')
}
run().catch(e => {
  console.error(e)
  process.exitCode = 1
})
