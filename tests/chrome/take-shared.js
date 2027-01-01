// העותק הנעול של התיקיות המשותפות (source/tools/take-shared.py), וייבוא חסר בבנייה. ב־Node, ב־Python וב־git, בלי דפדפן
const fs = require('fs'),
  os = require('os'),
  path = require('path'),
  { spawnSync } = require('child_process')
const root = path.join(__dirname, '..', '..'),
  source = path.join(root, 'source'),
  tool = path.join(source, 'tools', 'take-shared.py'),
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ky-take-')),
  clone = path.join(dir, 'clone'),
  code = path.join(dir, 'app', 'lib'),
  docs = path.join(dir, 'app', 'docs')
const run = (cmd, ...args) => {
  const r = spawnSync(cmd, args, { encoding: 'utf8' })
  return { ok: r.status === 0, out: (r.stdout + r.stderr).trim().replace(/\r\n/g, '\n') }
}
const python = (...args) => run(process.platform === 'win32' ? 'python' : 'python3', ...args)
const git = (...args) => {
  const r = run('git', '-C', clone, '-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'core.autocrlf=false', ...args)
  if (!r.ok) throw Error(r.out)
  return r.out
}
const write = (folder, name, data) => {
  const file = path.join(folder, name)
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, data)
}
const commit = () => (git('add', '-A'), git('commit', '-qm', 'x'), git('rev-parse', 'HEAD'))
const shared = (name, data) => write(path.join(clone, 'source', 'src', 'shared'), name, data)
// רק השורה האחרונה של הסירוב, בלי נתיבים ומספרי commit שמשתנים בכל הרצה
const clean = s =>
  s
    .split(dir + path.sep)
    .join('')
    .replace(/\\/g, '/')
    .replace(/[0-9a-f]{40}/g, '<commit>')
const take = (...args) => clean(python(tool, 'take', ...args, '--clone', clone, '--branch', 'next').out)
const both = ['--code', code, '--tests', docs]
const check = () => clean(python(tool, 'check', code, docs).out) || 'תקין'
// מקלקלים קובץ אחד בעותק, בודקים, ומחזירים
const spoil = (folder, name, change) => {
  const file = path.join(folder, name),
    before = fs.existsSync(file) ? fs.readFileSync(file) : null
  change(file)
  const found = check()
  before ? fs.writeFileSync(file, before) : fs.unlinkSync(file)
  return found
}

const o = {}
fs.mkdirSync(clone)
git('init', '-q', '-b', 'next')
shared('a.js', "// © רושם\nimport { b } from './sub/b.js'\nexport const a = b\n")
shared('sub/b.js', '// © רושם\nexport const b = 1\n')
shared('old.js', '// © רושם\nexport const old = 1\n')
write(path.join(clone, 'tests', 'shared'), 'words.json', '{}\n')
write(path.join(clone, 'tests', 'shared'), 'doc.docx', Buffer.from([80, 75, 0, 13, 10, 1]))
const first = commit()
git('tag', 'v1')
o.take = take('v1', ...both)
const lock = JSON.parse(fs.readFileSync(path.join(code, 'LOCK.json'), 'utf8'))
o.lock = { from: lock.from, folder: lock.folder, sameCommit: lock.commit === first, locked: Object.keys(lock.files) }
o.check = check()
o.line = spoil(code, 'sub/b.js', f => fs.appendFileSync(f, '\n'))
o.binary = spoil(docs, 'doc.docx', f => fs.writeFileSync(f, Buffer.from([80, 75, 0, 10, 1])))
o.crlf = spoil(code, 'a.js', f => fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace(/\n/g, '\r\n')))
o.missing = spoil(code, 'sub/b.js', f => fs.unlinkSync(f))
o.extra = spoil(docs, 'more.txt', f => fs.writeFileSync(f, 'x'))

// עדכון: קובץ שהוסר במקור יורד גם מהעותק, ותיקון שנעשה ביד בעותק לא נדרס
shared('sub/b.js', '// © רושם\nexport const b = 2\n')
fs.unlinkSync(path.join(clone, 'source', 'src', 'shared', 'old.js'))
const second = commit()
fs.appendFileSync(path.join(code, 'a.js'), '// תיקון\n')
o.byHand = take(second, ...both)
fs.writeFileSync(path.join(code, 'a.js'), fs.readFileSync(path.join(clone, 'source', 'src', 'shared', 'a.js')))
o.update = take(second, ...both)
o.updated = [check(), fs.readdirSync(code).sort()]
const taken = path.join(dir, 'taken')
write(taken, 'mine.txt', 'x')
o.otherFolder = take(second, '--code', taken)

// מה שלא נלקח: commit שלא מוזג, ייבוא חסר, ייבוא מחוץ לתיקייה, וקובץ בלי שורת הזכויות
git('checkout', '-q', '-b', 'topic')
shared('c.js', '// © רושם\n')
o.unmerged = take(commit(), ...both)
git('checkout', '-q', 'next')
shared(
  'd.js',
  "// © רושם\nexport {\n  x\n} from './none.js'\nimport '../util.js'\nimport 'fflate'\nconst y = () => import('./sub/b.js')\n"
)
shared('e.js', 'export const e = 1\n')
o.refused = take(commit(), ...both)
o.still = check()

// מנוע העימוד: רק מה שהקבצים שביקשו מייבאים, עם סגנונות הדף והחבילות. בפעם הבאה מספיק ה־commit
const engine = path.join(dir, 'app', 'engine'),
  file = (name, data) => write(path.join(clone, 'source'), name, data),
  engineFiles = () => Object.keys(JSON.parse(fs.readFileSync(path.join(engine, 'LOCK.json'), 'utf8')).files)
file('package.json', '{ "version": "9.1.0" }')
for (const f of ['runtime.js', 'runtime-LICENSE.txt', 'NOTICES.md']) file('vendor/' + f, 'x\n')
file('src/styles/01.css', '.page {}\n')
file('src/layout/a.js', "import 'fflate'\nexport const a = () => import('../doc/b.js')\n")
file('src/doc/b.js', 'export const b = 1\n')
file('src/ui/window.js', 'export const w = 1\n')
const engineTake = (...args) => take(...args, '--engine', engine),
  third = commit()
o.engineFirst = engineTake(third)
o.engine = engineTake(third, '--entry', 'layout/a.js')
const engineLock = JSON.parse(fs.readFileSync(path.join(engine, 'LOCK.json'), 'utf8'))
o.engineLock = { version: engineLock.version, entries: engineLock.entries, paths: engineFiles() }
file('src/doc/b.js', "import './c.js'\n")
o.engineMissing = engineTake(commit())
file('src/doc/c.js', 'export const c = 1\n')
o.engineNext = [engineTake(commit()), engineFiles().includes('src/doc/c.js')]
fs.appendFileSync(path.join(engine, 'src/doc/c.js'), '//\n')
o.engineChanged = clean(python(tool, 'check', engine).out)

// הקבצים שבמאגר עצמו: אותם כללים
const ownFolders = [path.join(source, 'src', 'shared'), path.join(root, 'tests', 'shared')]
o.repository = ownFolders.flatMap((from, i) => {
  const own = path.join(dir, 'own' + i)
  fs.cpSync(from, own, { recursive: true })
  write(own, 'LOCK.json', JSON.stringify({ files: {} }))
  return clean(python(tool, 'check', own).out)
    .split('\n')
    .filter(x => !x.endsWith(': not in LOCK.json'))
})

// הבנייה של רושם נעצרת על ייבוא חסר, גם כשהוא נפתח רק בלחיצה
const copy = path.join(dir, 'source')
for (const x of ['build.py', 'src', 'vendor']) fs.cpSync(path.join(source, x), path.join(copy, x), { recursive: true })
write(
  copy,
  'src/broken.js',
  "import {\n  x\n} from './none.js'\nexport const open = () => import('./later.js').then(x)\n"
)
const built = python(path.join(copy, 'build.py'), path.join(dir, 'out.html'))
o.build = { ok: built.ok, out: built.out.split('\n').slice(-2), file: fs.existsSync(path.join(dir, 'out.html')) }

console.log(JSON.stringify(o, null, 1))
fs.rmSync(dir, { recursive: true, force: true })
