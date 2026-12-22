// ONLYOFFICE ככלי בדיקה בלבד (לא חלק מהתוכנה) – גרסת Node של oo.sh, שעובדת גם ב־Windows.
// usage: node oo.js <in.docx> <out.pdf|out.docx|out.txt>    (docx→docx = שמירה מחדש דרך הפורמט הפנימי .bin, כמו ב־oo.sh)
// Windows: x2t.exe של ONLYOFFICE Desktop Editors (או OO_X2T=<נתיב ל־x2t.exe>) עם הגופנים שהעורך כבר הכין
//          (%LOCALAPPDATA%\ONLYOFFICE\DesktopEditors\data\fonts\AllFonts.js, או OO_FONTS=<תיקייה>).
//          ב־Windows x2t מקבל קובץ הגדרות XML (הצורה "x2t in out" נכשלת שם בלי AllFonts.js ליד ה־exe).
// Linux:   מפעיל את oo.sh (Document Server, הוראות התקנה בראשו).
const fs = require('fs'),
  path = require('path'),
  os = require('os'),
  { execFileSync } = require('child_process')
const WIN = process.platform === 'win32'
function x2tPath() {
  const c = [
    process.env.OO_X2T,
    ...['ProgramFiles', 'ProgramFiles(x86)', 'LOCALAPPDATA'].map(
      v =>
        process.env[v] &&
        path.join(
          process.env[v],
          v === 'LOCALAPPDATA' ? 'Programs' : '',
          'ONLYOFFICE',
          'DesktopEditors',
          'converter',
          'x2t.exe'
        )
    )
  ]
  return c.find(p => p && fs.existsSync(p)) || null
}
function fontsDir() {
  const d =
    process.env.OO_FONTS || path.join(process.env.LOCALAPPDATA || '', 'ONLYOFFICE', 'DesktopEditors', 'data', 'fonts')
  return fs.existsSync(path.join(d, 'AllFonts.js')) ? d : null
}
function available() {
  return WIN ? !!(x2tPath() && fontsDir()) : fs.existsSync(process.env.OO || '/opt/onlyoffice-ds')
}
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
function x2t(from, to) {
  const exe = x2tPath(),
    fonts = fontsDir()
  if (!exe) throw new Error('ONLYOFFICE x2t.exe not found (OO_X2T=<path>)')
  if (!fonts) throw new Error('ONLYOFFICE AllFonts.js not found – open ONLYOFFICE once, or OO_FONTS=<dir>')
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kyx2t-')),
    xml = path.join(tmp, 'task.xml')
  fs.mkdirSync(path.join(tmp, 't'))
  fs.writeFileSync(
    xml,
    '<?xml version="1.0" encoding="utf-8"?>\n<TaskQueueDataConvert>' +
      '<m_sFileFrom>' +
      esc(from) +
      '</m_sFileFrom><m_sFileTo>' +
      esc(to) +
      '</m_sFileTo>' +
      '<m_sAllFontsPath>' +
      esc(path.join(fonts, 'AllFonts.js')) +
      '</m_sAllFontsPath><m_sFontDir>' +
      esc(fonts) +
      '</m_sFontDir>' +
      '<m_sTempDir>' +
      esc(path.join(tmp, 't')) +
      '</m_sTempDir><m_bIsNoBase64>true</m_bIsNoBase64></TaskQueueDataConvert>\n'
  )
  try {
    execFileSync(exe, [xml], { stdio: 'pipe', timeout: 180000 })
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
  if (!fs.existsSync(to) || !fs.statSync(to).size) throw new Error('x2t produced nothing: ' + to)
}
function convert(inp, out) {
  inp = path.resolve(inp)
  out = path.resolve(out)
  if (!WIN) {
    execFileSync(path.join(__dirname, 'oo.sh'), [inp, out], { stdio: 'pipe' })
    return
  }
  if (fs.existsSync(out)) fs.rmSync(out)
  if (/\.docx$/i.test(inp) && /\.docx$/i.test(out)) {
    // DOCX → DOCX: x2t מעתיק בלי לגעת, לכן עוברים דרך הפורמט הפנימי – כך הקובץ נכתב מחדש בכותב של ONLYOFFICE
    const t = fs.mkdtempSync(path.join(os.tmpdir(), 'kyoo-')),
      bin = path.join(t, 'x.bin')
    try {
      x2t(inp, bin)
      x2t(bin, out)
    } finally {
      fs.rmSync(t, { recursive: true, force: true })
    }
  } else x2t(inp, out)
}
// מספר העמודים ב־PDF: pdfinfo אם יש (Linux), אחרת ספירת /Type /Page (ה־PDF של ONLYOFFICE לא דוחס את המילונים)
function pdfPages(file) {
  if (!WIN)
    try {
      const m = /Pages:\s+(\d+)/.exec(execFileSync('pdfinfo', [file]).toString())
      if (m) return +m[1]
    } catch {}
  return (fs.readFileSync(file, 'latin1').match(/\/Type\s*\/Page(?![A-Za-z])/g) || []).length
}
module.exports = { convert, pdfPages, available }
if (require.main === module) {
  const [a, b] = process.argv.slice(2)
  if (!a || !b) {
    console.error('usage: node oo.js <in.docx> <out.pdf|out.docx|out.txt>')
    process.exit(2)
  }
  try {
    convert(a, b)
  } catch (e) {
    console.error(String(e.message).split('\n')[0])
    process.exit(3)
  }
}
