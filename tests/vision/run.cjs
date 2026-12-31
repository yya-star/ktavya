// Entrypoint for the focused UI and file-format regression checks.
const fs = require('node:fs')
const path = require('node:path')
const { execFileSync } = require('node:child_process')

const html = path.resolve(process.argv[2] || 'Roshem.html')
if (!fs.statSync(html).isFile()) throw Error('Expected the built HTML file')
const out = path.resolve(process.argv[3] || 'out/vision-tests')
const docx = path.join(out, 'roundtrip')
fs.mkdirSync(path.join(out, 'evidence'), { recursive: true })
function check(name, ...args) {
  console.log('Running', name)
  execFileSync(process.execPath, [path.join(__dirname, name + '.cjs'), ...args], { cwd: out, stdio: 'inherit' })
}
check('architecture')
check('maintenance', html)
check('recovery', html)
for (const name of ['workspace', 'matrix', 'actions', 'qa', 'object', 'risk', 'office']) check(name, html)
check('studio', html, path.join(out, 'evidence'))
check('adaptive', html, path.join(out, 'evidence'))
check('compact', html)
check('noteList', html, path.join(out, 'evidence'))
check('continuity', html, path.join(out, 'continuity'))
check('headers', html, path.join(out, 'headers.pdf'))
check('integrity', html)
check('clipboard', html)
check('preserve', html, path.join(out, 'preserve'))
check('paragraph', html, path.join(out, 'paragraph'))
check('table', html, path.join(out, 'table'))
execFileSync(process.env.PYTHON || 'python', [path.join(__dirname, 'check_controls.py'), out], {
  cwd: out,
  stdio: 'inherit'
})
check('roundtrip', html, docx)
execFileSync(process.env.PYTHON || 'python', [path.join(__dirname, 'check_docx.py'), docx], {
  cwd: out,
  stdio: 'inherit'
})
check('print', html, path.join(out, 'print.pdf'))
