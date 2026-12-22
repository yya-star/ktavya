// node --experimental-vm-modules tests/ux/visual-workspace.cjs
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { buildModules } = require('./build-modules.cjs')

async function run() {
  const { module: load } = await buildModules()
  const { docState } = await load('ctx/doc')
  const { userPrefs } = await load('ctx/prefs')
  const { compactNoteItems } = await load('ui/notes/quicknotes')
  const css = fs.readFileSync(path.resolve(__dirname, '../../source/src/styles/29-visual-workspace.css'), 'utf8')
  assert.doesNotMatch(css, /\.ProseMirror|\.sheet-shell|\.paper\b|\.page\b|\.pw-sheet|\.pages-wrap|@media print/)
  assert.ok(css.includes('body.visual-workspace'))
  const calls = []
  const action = (id, name) => ({
    textContent: name,
    title: 'test ' + name,
    dataset: { action: id },
    isConnected: true,
    click: () => calls.push(id)
  })
  const series = action('note:s1', 'ביאורי לשון')
  const nested = action('note_nested', 'ביאור פנימי')
  const back = action('back_to_anchor', 'חזרה לציון')
  const disabled = action('note:unavailable', 'לא זמין')
  disabled.disabled = true
  const tab = { meta: {} }
  docState.tab = tab
  userPrefs.prefs = {}
  let collapsed = false
  const strip = {
    classList: { contains: k => k === 'collapsed' && collapsed },
    querySelectorAll: () => [series, nested, back, disabled]
  }
  nested.hidden = back.hidden = true
  const initial = compactNoteItems(strip)
  assert.deepEqual(initial.map(item => item.label), ['ביאורי לשון'])
  initial[0].run()
  assert.deepEqual(calls, ['note:s1'])
  // Simulate a stale menu while changing document, available systems, or preferences.
  docState.tab = {}
  initial[0].run()
  docState.tab = tab
  series.isConnected = false
  initial[0].run()
  series.isConnected = true
  collapsed = true
  assert.equal(compactNoteItems(strip).length, 0)
  initial[0].run()
  collapsed = false
  strip.hidden = true
  assert.equal(compactNoteItems(strip).length, 0)
  initial[0].run()
  strip.hidden = false
  userPrefs.prefs.visualWorkspace = false
  assert.equal(compactNoteItems(strip).length, 0)
  initial[0].run()
  assert.deepEqual(calls, ['note:s1'])
  userPrefs.prefs.visualWorkspace = true
  back.hidden = false
  const word = compactNoteItems(strip)
  assert.deepEqual(word.map(item => item.commandId), ['note:s1', 'back_to_anchor'])
  nested.hidden = false
  const all = compactNoteItems(strip)
  assert.deepEqual(all.map(item => item.commandId), ['note:s1', 'note_nested', 'back_to_anchor'])
  all[1].run()
  back.hidden = true
  all[2].run()
  assert.deepEqual(calls, ['note:s1', 'note_nested'])
  console.log('Visual workspace: filtered note actions, document switch, collapsed/hidden/stale targets, opt-out and CSS scope')
}
run().catch(error => {
  console.error(error)
  process.exitCode = 1
})
