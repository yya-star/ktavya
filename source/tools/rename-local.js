// שינוי שם של משתנה מקומי לפי TypeScript (findRenameLocations) – רק המופעים של אותו משתנה, בתחום שלו.
// שימוש: node rename.js <קובץ> <שורה>:<שם>=<שם חדש> ...   (שורה = שורת ההצהרה, 1־based)
// מסרב אם השם החדש כבר נראה (בתחום) באחד המקומות שבהם המשתנה מופיע.
const path = require('path')
const fs = require('fs')
const ts = require(path.join(__dirname, '../../tests/types/node_modules/typescript'))
const file = path.resolve(process.argv[2])
const specs = process.argv.slice(3).map(s => {
  const m = s.match(/^(\d+):([\w$]+)=([\w$]+)$/)
  if (!m) throw new Error('bad spec ' + s)
  return { line: +m[1], from: m[2], to: m[3] }
})
let text = fs.readFileSync(file, 'utf8'),
  version = 0
const host = {
  getScriptFileNames: () => [file],
  getScriptVersion: () => String(version),
  getScriptSnapshot: f =>
    path.resolve(f) === file
      ? ts.ScriptSnapshot.fromString(text)
      : fs.existsSync(f)
        ? ts.ScriptSnapshot.fromString(fs.readFileSync(f, 'utf8'))
        : undefined,
  getCurrentDirectory: () => path.dirname(file),
  getCompilationSettings: () => ({
    allowJs: true,
    checkJs: false,
    noResolve: true,
    target: ts.ScriptTarget.ESNext,
    module: ts.ModuleKind.ESNext
  }),
  getDefaultLibFileName: o => ts.getDefaultLibFilePath(o),
  fileExists: f => fs.existsSync(f),
  readFile: f => fs.readFileSync(f, 'utf8')
}
const ls = ts.createLanguageService(host)
let failed = 0
for (const { line, from, to } of specs) {
  const prog = ls.getProgram()
  const sf = prog.getSourceFiles().find(f => path.resolve(f.fileName) === file)
  const lineStart = sf.getPositionOfLineAndCharacter(line - 1, 0)
  const lineEnd = text.indexOf('\n', lineStart)
  const re = new RegExp('(?<![\\w$.])' + from.replace('$', '\\$') + '(?![\\w$])', 'g')
  re.lastIndex = lineStart
  const m = re.exec(text)
  if (!m || m.index > lineEnd) {
    console.log('NOT ON LINE', line, from)
    failed++
    continue
  }
  const locs = ls.findRenameLocations(file, m.index, false, false, { providePrefixAndSuffixTextForRename: true })
  if (!locs || !locs.length) {
    console.log('NO LOCATIONS', line, from)
    failed++
    continue
  }
  if (locs.some(l => path.resolve(l.fileName) !== file)) {
    console.log('EXPORTED/SHARED – skip', line, from)
    failed++
    continue
  }
  const checker = prog.getTypeChecker()
  const clash = locs.some(l => {
    const n = ts.getTokenAtPosition(sf, l.textSpan.start)
    return checker.getSymbolsInScope(n, ts.SymbolFlags.Value | ts.SymbolFlags.Alias).some(x => x.name === to)
  })
  if (clash) {
    console.log('CONFLICT', line, from, '->', to)
    failed++
    continue
  }
  for (const l of [...locs].sort((a, b) => b.textSpan.start - a.textSpan.start)) {
    const repl = (l.prefixText || '') + to + (l.suffixText || '')
    text = text.slice(0, l.textSpan.start) + repl + text.slice(l.textSpan.start + l.textSpan.length)
  }
  version++
  console.log('ok', line, from, '->', to, locs.length)
}
fs.writeFileSync(file, text)
if (failed) process.exitCode = 1
