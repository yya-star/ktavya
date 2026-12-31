// THIRD-PARTY.txt, שנכנס למתקינים: כל רישיון וכל גופן שב־source/vendor נמצאים בו, והוא עדכני. Node ו־Python, בלי דפדפן
const fs = require('fs'),
  os = require('os'),
  path = require('path'),
  { spawnSync } = require('child_process')
const source = path.join(__dirname, '..', '..', 'source'),
  read = (...p) => fs.readFileSync(path.join(source, ...p), 'utf8').replace(/\r\n/g, '\n'),
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ky-licenses-'))

const walk = dir =>
  fs
    .readdirSync(dir, { withFileTypes: true })
    .flatMap(e => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]))
const families = css => [...new Set([...css.matchAll(/font-family:\s*"([^"]+)"/g)].map(m => m[1]))]

/** בונה את הקובץ מעותק של vendor אחרי שינוי: null כשהבנייה נעצרה */
function build(name, change = () => {}) {
  const vendor = path.join(tmp, name),
    out = path.join(tmp, name + '.txt')
  fs.cpSync(path.join(source, 'vendor'), vendor, { recursive: true })
  change(vendor)
  const r = spawnSync(
    process.platform === 'win32' ? 'python' : 'python3',
    [path.join(source, 'tools', 'third_party.py'), out, '--vendor', vendor],
    { encoding: 'utf8' }
  )
  return r.status === 0 ? fs.readFileSync(out, 'utf8') : null
}

const shipped = read('windows-wails', 'THIRD-PARTY.txt'),
  vendor = path.join(source, 'vendor'),
  credits = read('src', 'ui', 'dialogs', 'info.js')
const o = {
  // רשימות של מה שחסר
  licenses: walk(vendor)
    .filter(f => /licen[cs]e|ofl|gpl/i.test(path.basename(f)))
    .map(f => path.relative(source, f).replace(/\\/g, '/'))
    .filter(f => !shipped.includes(read(f).trim())),
  launcher: walk(path.join(source, 'windows-wails'))
    .map(f => path.relative(source, f).replace(/\\/g, '/'))
    .filter(f => /licenses\/|LICENSE/.test(f))
    .filter(f => !shipped.includes(read(f).trim())),
  fonts: families(read('vendor', 'fonts.css')).filter(f => !shipped.includes(f)),
  fontsInHelp: families(read('vendor', 'fonts.css')).filter(
    f => !credits.includes(f) && !(/^Noto .*Hebrew$/.test(f) && credits.includes('Noto Hebrew'))
  ),
  taameySource: /fonts-src\/taamey-frank-clm/.test(shipped) && /https:\/\/github\.com\/yya-star\/ktavya/.test(shipped),
  upToDate: build('same') === shipped,
  // הבנייה נעצרת כשחסר משהו
  stops: {
    newFont:
      build('font', v => fs.appendFileSync(path.join(v, 'fonts.css'), '@font-face{font-family:"Lorem Sans"}')) === null,
    newLibrary: build('library', v => fs.writeFileSync(path.join(v, 'lorem.min.js'), '')) === null,
    noFontLicense: build('nofont', v => fs.rmSync(path.join(v, 'mekorot-OFL.txt'), { force: true })) === null,
    noLibraryLicense: build('nolib', v => fs.rmSync(path.join(v, 'fuse-LICENSE.txt'), { force: true })) === null
  },
  newLicense: !!build('license', v =>
    fs.writeFileSync(path.join(v, 'lorem-LICENSE.txt'), 'lorem ipsum dolor')
  )?.includes('lorem ipsum dolor'),
  installers: Object.fromEntries(
    [
      ['installer', 'ktavya.nsi'],
      ['windows-wails', 'setup.nsi'],
      ['installer', 'wordlayout.nsh']
    ].map(p => [p[1], /^\s*File .*THIRD-PARTY\.txt"/m.test(read(...p))])
  )
}
fs.rmSync(tmp, { recursive: true, force: true })
console.log(JSON.stringify(o, null, 1))
