// שני מנועי העימוד עצמאיים: אף אחד לא מייבא מהשני, ורק choose.js מכיר את שניהם
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const root = path.join(__dirname, '../../source/src/layout')
const importsOf = file =>
  [...fs.readFileSync(file, 'utf8').matchAll(/(?:from\s+|import\s*\(\s*)['"](\.[^'"]+)['"]/g)].map(m =>
    path.relative(root, path.resolve(path.dirname(file), m[1])).replaceAll('\\', '/')
  )
const files = dir => fs.readdirSync(path.join(root, dir), { recursive: true }).filter(f => f.endsWith('.js'))

for (const f of files('lines'))
  for (const target of importsOf(path.join(root, 'lines', f)))
    assert.ok(target.startsWith('lines/') || target.startsWith('../'), 'lines/' + f + ' מייבא מהמנוע הקודם: ' + target)
for (const f of files('.').filter(f => !f.startsWith('lines') && f !== 'choose.js'))
  for (const target of importsOf(path.join(root, f)))
    assert.ok(!target.startsWith('lines/'), f + ' מייבא ממנוע השורות: ' + target)
console.log('Layout engines are independent')
