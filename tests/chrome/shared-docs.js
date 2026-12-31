// מסמכי הבדיקה המשותפים (tests/shared), ב־Node בלבד: היוצר נותן אותם בתים כמו הקבצים שבמאגר, וכל המילים אקראיות
const fs = require('fs'),
  os = require('os'),
  path = require('path'),
  { execFileSync } = require('child_process')
const shared = path.join(__dirname, '..', 'shared'),
  maker = path.join(__dirname, '..', 'tools', 'shared-docs.py'),
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ky-shared-'))
execFileSync(process.platform === 'win32' ? 'python' : 'python3', [maker, dir])
// ב־Windows ייתכן שקובץ הטקסט יצא מהמאגר עם CRLF
const read = file => {
  const bytes = fs.readFileSync(file)
  return file.endsWith('.json') ? bytes.toString('utf8').replace(/\r\n/g, '\n') : bytes.toString('base64')
}
const made = fs.readdirSync(dir).sort(),
  { docs } = JSON.parse(read(path.join(shared, 'note-docs.json')))
const known = new Set(/WORDS = '([^']+)'/.exec(fs.readFileSync(maker, 'utf8'))[1].split(' ')),
  texts = Object.values(docs).flatMap(d => [...d.body, ...d.notes.flatMap(n => n.paragraphs)])
console.log(
  JSON.stringify(
    {
      made,
      changed: made.filter(f => read(path.join(dir, f)) !== read(path.join(shared, f))),
      missing: fs.readdirSync(shared).filter(f => f.endsWith('.docx') && !made.includes(f)),
      otherWords: texts.flatMap(t => t.trim().split(/\s+/)).filter(w => !known.has(w))
    },
    null,
    1
  )
)
fs.rmSync(dir, { recursive: true })
