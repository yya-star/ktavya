// node --experimental-vm-modules tests/ux/visual-note-dialogs.cjs
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { buildModules } = require('./build-modules.cjs')
const src = path.resolve(__dirname, '../../source/src')
const read = rel => fs.readFileSync(path.join(src, rel), 'utf8')

async function run() {
  const { module: load } = await buildModules()
  const { PREF_DEFAULTS } = await load('io/storage')
  const { VISUAL_FLAGS } = await load('ui/shell/visual-flags')
  assert.equal(PREF_DEFAULTS.visualNoteDialogs, true)
  assert.equal(VISUAL_FLAGS.find(([key]) => key === 'visualNoteDialogs')[1], 'visual-note-dialogs')
  const css = read('styles/36-visual-note-dialogs.css').replace(/\/\*[\s\S]*?\*\//g, '')
  // כל סלקטור חייב להיות תחום למתג, וללא עיצוב גוף החיבור או משטחי דף.
  const selectors = css.match(/[^{}]+(?=\{)/g)
  assert(selectors.length > 20)
  for (const selector of selectors) {
    const trimmed = selector.trim()
    if (trimmed.startsWith('@media')) {
      assert.match(trimmed, /^@media screen/)
      continue
    }
    assert.match(trimmed, /^body\.visual-note-dialogs\b/)
    assert.doesNotMatch(trimmed, /\.ProseMirror|\.note-editor|\.desk-editor|\.desk-card\b|\.sys-sample-paper|\.nf-prev|\.page\b|\.paper\b/)
  }
  for (const [file, hook] of [
    ['ui/dialogs/refs.js', 'small ref-dialog'],
    ['ui/dialogs/comments.js', 'small cmt-dialog'],
    ['ui/bookmarks.js', 'bookmark-dialog'],
    ['ui/notes/notesform.js', 'mid notes-form-dialog']
  ]) assert.ok(read(file).includes(hook), hook)
  console.log('Visual note dialogs: flag, screen-only scope, document isolation and dialog hooks')
}
run().catch(error => {
  console.error(error)
  process.exitCode = 1
})
