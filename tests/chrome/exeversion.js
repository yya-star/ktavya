// פרטי הגרסה שבקובץ התוכנה: בלעדיהם רושם לא מופיע ב"פתח באמצעות" של Windows. Node ו־Python, בלי דפדפן
const fs = require('fs'),
  os = require('os'),
  path = require('path'),
  { spawnSync } = require('child_process')
const source = path.join(__dirname, '..', '..', 'source'),
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ky-exeversion-'))
const r = spawnSync(
  process.platform === 'win32' ? 'python' : 'python3',
  [
    path.join(source, 'tools', 'version_resource.py'),
    path.join(source, 'windows-wails', 'rsrc_windows_amd64.syso'),
    path.join(tmp, 'out.syso'),
    '1.2.3'
  ],
  { encoding: 'utf8' }
)
fs.rmSync(tmp, { recursive: true, force: true })
console.log(JSON.stringify(r.status === 0 ? JSON.parse(r.stdout) : { error: r.stderr }, null, 1))
