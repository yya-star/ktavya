const assert = require('node:assert/strict')
const { buildModules } = require('./build-modules.cjs')

async function run() {
  const { mods } = await buildModules()
  for (const [name, mod] of mods) {
    if (mod.status !== 'unlinked') continue
    await mod.link(key => {
      assert.ok(mods.has(key), 'Missing module: ' + name + ' → ' + key)
      return mods.get(key)
    })
  }
  console.log('Linked ' + mods.size + ' offline ES modules (including lazy modules)')
}
run().catch(e => {
  console.error(e)
  process.exitCode = 1
})
