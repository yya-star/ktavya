// בדיקה סטטית של תחולת הסגנון: התערבות במעטפת בלבד, נבדקת בדפדפן בתרחיש המקביל.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const css = fs.readFileSync(path.resolve(__dirname, '../../source/src/styles/34-visual-dialogs.css'), 'utf8')
const clean = css.replace(/\/\*[\s\S]*?\*\//g, '')
assert.match(clean.trim(), /^@media screen\s*\{/)
const selector = /(?:^|[{}])\s*([^{}]+?)\s*\{/g
for (const [, head] of clean.matchAll(selector)) {
  if (head.startsWith('@media')) {
    assert.match(head, /^@media (?:screen|\(max-width: 560px\))$/)
    continue
  }
  assert(head.includes('body.visual-dialogs'), 'missing appearance flag: ' + head)
  assert(head.includes('.dlg:not(:where(.settings, .style-manager, .pp-dlg, .layout-trial, .pdf-preview))'))
}
assert.doesNotMatch(clean, /\.ProseMirror|\.sheet-shell|\.pw-sheet|\.pages-wrap|--paper\s*:|@media print|!important/)
assert.match(clean, /grid-template-columns:\s*minmax\(0, 1fr\);/)
assert.match(clean, /:focus-visible/)
console.log('Visual dialog shell: flag scope, print and special dialog exclusions, narrow form and focus')
