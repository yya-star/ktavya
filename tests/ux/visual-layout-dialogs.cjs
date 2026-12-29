// Verify that all new style rules remain opt-out, local to dialogs and screen-only.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const root = path.resolve(__dirname, '../../')
const read = p => fs.readFileSync(path.join(root, p), 'utf8')
const css = read('source/src/styles/35-visual-layout-dialogs.css').replace(/\/\*[\s\S]*?\*\//g, '')
const stack = []
let last = 0
let rules = 0
for (const m of css.matchAll(/[{}]/g)) {
  const part = css.slice(last, m.index).trim()
  if (m[0] === '{') {
    if (part.startsWith('@')) assert.match(part, /^@media screen(?:\s|$)/)
    else {
      assert.equal(stack.at(-1), 'media', 'dialog CSS must be screen-only')
      // All selector arms begin with the feature flag; the match handles grouped :is arguments.
      let depth = 0
      let start = 0
      for (let i = 0; i <= part.length; i++) {
        if (part[i] === '(') depth++
        if (part[i] === ')') depth--
        if ((part[i] === ',' && !depth) || i === part.length) {
          assert.match(part.slice(start, i).trim(), /^body\.visual-layout-dialogs(?:\.theme-dark)?\s+\.dlg\b/)
          start = i + 1
        }
      }
      assert.equal(depth, 0)
      assert.doesNotMatch(part, /\.ProseMirror|\.ky-doc|\.page(?![\w-])|\.paper\b|\.pp-(?:stage|host|sheet|row)\b|\.trial-(?:measure|sheet|frame)\b|\.lw-real-(?:frame|row)\b|\.pdf-frame\b|#print-root/)
      rules++
    }
    stack.push(part.startsWith('@') ? 'media' : 'rule')
  } else {
    assert(stack.length)
    stack.pop()
  }
  last = m.index + 1
}
assert.equal(stack.length, 0)
assert(rules > 60)
for (const name of ['cols-dlg', 'mg-dlg', 'page-setup', 'hfz-dlg', 'layout-paragraph', 'layout-section',
  'ot-picker', 'imgd-side', 'lw-steps', 'pr-cards', 'pf', 'pp-bar', 'trial-controls', 'pdf-preview']) {
  assert(css.includes('.' + name), name)
}
assert.match(read('source/src/ui/dialogs/paragraph.js'), /size: 'mid layout-paragraph'/)
assert.match(read('source/src/ui/dialogs/section.js'), /size: 'small layout-section'/)
console.log('Visual layout dialogs: scoped screen-only rules, responsive forms and no page geometry selectors')
