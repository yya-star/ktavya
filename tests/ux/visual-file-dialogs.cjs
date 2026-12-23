const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const read = p => fs.readFileSync(path.resolve(__dirname, '../../source/src', p), 'utf8')
const css = read('styles/37-visual-file-dialogs.css')
assert.match(css, /@media screen\s*\{/)
const selectors = [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{[^{}]*\}/g)]
assert(selectors.length > 25)
for (const [, rule] of selectors) {
  const normalized = rule.trim().replace(/^(?:@media[^\n]+\n)?/, '')
  assert(normalized.startsWith('body.visual-file-dialogs ' ) || normalized.startsWith('body.visual-file-dialogs.'), normalized)
  assert(!/\.ProseMirror|\.page(?:\b|\s)|\.docx-preview-paper|\.ky-doc|\.bk-thumb|\.newdoc-thumb/.test(normalized))
}
const versions = read('ui/dialogs/versions.js')
assert(versions.includes("size: 'mid file-versions'"))
assert(versions.includes("size: 'mid file-library'"))
assert(versions.includes("'draft-unsaved'"))
for (const className of ['.bs-side', '.bs-grid', '.newdoc-card', '.rc-list', '.file-library', '.plg-row', '.tour-box', '.alert-bar']) {
  assert(css.includes(className), className)
}
assert.match(css, /@media \(max-width: 520px\)/)
console.log('Visual file dialogs: scope, responsive styles, data/preview protection and dialog hooks passed')
