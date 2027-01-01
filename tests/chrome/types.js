// בדיקת טיפוסים (@ts-check + JSDoc) לקבצים השבירים: io/disk, io/fileops (+ fileops/*), ui/pages/onpage, ui/pages/pagewrite (+ shared, notesacc).
// דרוש: cd tests/types && npm install (TypeScript + הטיפוסים של ProseMirror). בלי זה – SKIP.
const { execFileSync } = require('child_process'),
  path = require('path'),
  fs = require('fs')
const dir = path.join(__dirname, '..', 'types')
if (!fs.existsSync(path.join(dir, 'node_modules', 'prosemirror-state'))) {
  console.log(JSON.stringify({ skip: true, reason: 'run npm install in tests/types' }))
  process.exit(0)
}
let out = ''
try {
  // ישירות ולא דרך npx: ב־Windows ‏Node לא מריץ קובץ ‎.cmd, והבדיקה הייתה עוברת בלי לבדוק
  out = execFileSync(process.execPath, [path.join(dir, 'node_modules/typescript/bin/tsc'), '-p', dir], {
    encoding: 'utf8',
    stdio: 'pipe'
  })
} catch (e) {
  out = String(e.stdout || '') + String(e.stderr || '')
}
const errs = out
  .split('\n')
  .filter(l => /error TS/.test(l))
  .map(l => l.replace(/^.*source\/src\//, '').slice(0, 200))
const files = JSON.parse(fs.readFileSync(path.join(dir, 'tsconfig.json'), 'utf8')).files.map(f => path.basename(f))
const checked = files.filter(f => {
  const p = path.join(
    dir,
    JSON.parse(fs.readFileSync(path.join(dir, 'tsconfig.json'), 'utf8')).files.find(x => x.endsWith(f))
  )
  // בספרייה המשותפת השורה הראשונה היא שורת הזכויות
  return /^(\/\/ ©.*\r?\n)?\/\/ @ts-check/.test(fs.readFileSync(p, 'utf8'))
})
console.log(JSON.stringify({ files, checked, errors: errs.length, list: errs.slice(0, 20) }, null, 1))
