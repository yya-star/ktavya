// Keep the boundary check independent of a running browser or an installed editor.
const path = require('node:path')
const assert = require('node:assert/strict')
const ts = require(require.resolve('typescript', { paths: [path.resolve(__dirname, '../types')] }))
const root = path.resolve(__dirname, '../../source/src')
const relative = file => path.relative(root, file).split(path.sep).join('/')
const graph = new Map()
const commands = new Map()
const errors = []
const modules = ts.sys.readDirectory(root, ['.js'])
const known = new Set(modules.map(relative))

function addImports(file, source) {
  const id = relative(file)
  const edges = []
  graph.set(id, edges)
  function visit(node) {
    const call = ts.isCallExpression(node)
    const lazy = call && node.expression.kind === ts.SyntaxKind.ImportKeyword
    const spec = lazy ? node.arguments[0] : node.moduleSpecifier
    if (spec && ts.isStringLiteralLike(spec) && spec.text.startsWith('.')) {
      const imported = path.posix.normalize(path.posix.join(path.posix.dirname(id), spec.text))
      if (!known.has(imported)) errors.push(id + ' missing ' + imported)
      if (id.startsWith('layout/') && imported.startsWith('ui/')) errors.push(id + ' imports UI ' + imported)
      if (!lazy) edges.push(imported)
    }
    if (call && node.expression.text === 'def' && node.arguments[0] && ts.isStringLiteralLike(node.arguments[0])) {
      const key = node.arguments[0].text
      const loc = id + ':' + (1 + source.getLineAndCharacterOfPosition(node.getStart(source)).line)
      if (commands.has(key)) errors.push('Duplicate command ' + key + ' in ' + commands.get(key) + ' and ' + loc)
      commands.set(key, loc)
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
}

const directory = path.resolve(__dirname, '../types')
const config = ts.readConfigFile(path.join(directory, 'tsconfig.json'), ts.sys.readFile)
if (config.error) throw Error(config.error.messageText)
const setup = ts.parseJsonConfigFileContent(config.config, ts.sys, directory)
const program = ts.createProgram([...new Set([...setup.fileNames, ...modules])], {
  ...setup.options,
  checkJs: true,
  skipLibCheck: false,
  noUnusedLocals: true
})
// Check every module, including new ones. Legacy issues have a per-file, per-code
// ceiling. Lower limits only after inspecting the diff. Never update them during a test.
const limits = require('./diagnostic-limits.json')
for (const file of setup.fileNames.filter(f => f.endsWith('.d.ts'))) {
  const source = program.getSourceFile(file)
  for (const d of [...program.getSyntacticDiagnostics(source), ...program.getSemanticDiagnostics(source)])
    errors.push(path.basename(file) + ' TS' + d.code + ' ' + ts.flattenDiagnosticMessageText(d.messageText, ' '))
}
const targets = new Set(require('./checked-modules.json'))
let clean = 0
let outstanding = 0
for (const file of modules) {
  const id = relative(file)
  const source = program.getSourceFile(file)
  addImports(file, source)
  const report = diagnostic => {
    const line = 1 + source.getLineAndCharacterOfPosition(diagnostic.start || 0).line
    const message = ts.flattenDiagnosticMessageText(diagnostic.messageText, ' ')
    return id + ':' + line + ' TS' + diagnostic.code + ' ' + message
  }
  for (const diagnostic of program.getSyntacticDiagnostics(source)) errors.push(report(diagnostic))
  const counts = new Map()
  const strict = targets.delete(id)
  const diagnostics = program.getSemanticDiagnostics(source)
  if (!diagnostics.length) clean++
  outstanding += diagnostics.length
  for (const diagnostic of diagnostics) {
    const code = diagnostic.code
    const count = (counts.get(code) || 0) + 1
    counts.set(code, count)
    if (strict || count > (limits[id]?.[code] || 0)) errors.push(report(diagnostic))
    if (process.argv.includes('--details')) console.log(report(diagnostic))
  }
}
assert.deepEqual([...targets], [])
for (const file of Object.keys(limits)) assert.ok(known.has(file), 'Remove stale diagnostic limits for ' + file)
const done = new Set()
function validate(id, chain = []) {
  if (chain.includes(id)) return errors.push('Static import cycle ' + [...chain, id].join(' -> '))
  if (done.has(id)) return
  for (const next of graph.get(id) || []) validate(next, [...chain, id])
  done.add(id)
}
for (const id of graph.keys()) validate(id)
assert.deepEqual(errors, [])
console.log(
  'PASS',
  graph.size,
  'modules,',
  commands.size,
  'literal command IDs,',
  clean,
  'modules with no checkJs diagnostics,',
  outstanding,
  'legacy diagnostics within reviewed limits'
)
