const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const css = fs.readFileSync(path.join(__dirname, '../../source/src/styles/38-visual-popups.css'), 'utf8')
assert(css.includes('@media screen'))
assert(!/\.(?:ProseMirror|pagewrite|pw-sheet|page|paper)\b/.test(css))
for (const selector of css.matchAll(/(?:^|\n)\s*(body[^{}]+)\s*\{/g)) {
  assert(selector[1].split(/,\s*\n\s*/).every(s => s.startsWith('body.visual-popups')), selector[1])
}
for (const selector of ['.menu', '.fp-box', '.fp-group', '.fp-sample', '.sg-pop', '.findbar']) assert(css.includes(selector))
assert(css.includes('white-space: normal'))
assert(css.includes('forced-colors: active'))
console.log('Visual popups: menu, fonts, styles and search; screen-only and scoped')
