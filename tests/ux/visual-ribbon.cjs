// node --experimental-vm-modules tests/ux/visual-ribbon.cjs
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { buildModules } = require('./build-modules.cjs')

async function run() {
  const css = fs.readFileSync(path.resolve(__dirname, '../../source/src/styles/33-visual-ribbon.css'), 'utf8')
  const content = css.replace(/\/\*[\s\S]*?\*\//g, '')
  assert.doesNotMatch(content, /\.(ProseMirror|sheet-shell|paper|page|pw-sheet|pages-wrap)\b|@media print/)
  assert.doesNotMatch(content, /(?:^|[;{\n])\s*(?:display|position|width|height|min-width|max-width|min-height|max-height|padding(?:-[\w-]+)?|margin(?:-[\w-]+)?|gap|flex(?:-[\w-]+)?|overflow(?:-[xy])?)\s*:/m)
  // Every visual declaration remains screen-only and scoped to the independent preference.
  for (const [, selector] of content.matchAll(/(?:^|[{}])\s*([^{}]+)\{/g)) {
    assert.ok(selector.trim().startsWith('@media screen') || selector.trim().startsWith('body.visual-ribbon'))
    if (selector.trim().startsWith('body.visual-ribbon')) {
      // Commas inside :is() and :not() do not separate top-level selectors.
      let depth = 0
      let start = 0
      for (let i = 0; i <= selector.length; i++) {
        if (selector[i] === '(') depth++
        if (selector[i] === ')') depth--
        if ((selector[i] === ',' && depth === 0) || i === selector.length) {
          assert.match(selector.slice(start, i).trim(), /^body\.visual-ribbon\b/)
          start = i + 1
        }
      }
      assert.equal(depth, 0)
    }
  }
  assert.match(content, /\.ribbon-folded\.ribbon-pop/)
  assert.match(content, /aria-current='page'/)
  assert.match(content, /forced-colors: active/)
  const { module: load } = await buildModules()
  const { VISUAL_FLAGS, syncVisualFlags } = await load('ui/shell/visual-flags')
  const { checkPrefs } = await load('io/storage')
  const flag = VISUAL_FLAGS.find(([key]) => key === 'visualRibbon')
  assert.deepEqual(flag.slice(0, 2), ['visualRibbon', 'visual-ribbon'])
  const enabled = new Set()
  const body = { classList: { toggle: (name, on) => (on ? enabled.add(name) : enabled.delete(name)) } }
  syncVisualFlags(body, checkPrefs({ visualSurfaces: false }).prefs)
  assert.ok(enabled.has('visual-ribbon'))
  assert.ok(!enabled.has('visual-surfaces'))
  syncVisualFlags(body, checkPrefs({ visualRibbon: false }).prefs)
  assert.ok(!enabled.has('visual-ribbon'))
  assert.ok(enabled.has('visual-surfaces'))
  console.log('Ribbon visual preference: independent rollback, screen scope, no sizing changes')
}
run().catch(error => {
  console.error(error)
  process.exitCode = 1
})
