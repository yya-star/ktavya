// npm test – בונה את KtavYad.html ומריץ את כל בדיקות Chrome (tests/chrome/run-all.js).
// ארגומנטים עוברים הלאה, למשל: npm test -- --only=v344   או   npm test -- --jobs=4
// דורש: Python, ‏Chrome (משתנה CHROME אם לא בנתיב ברירת המחדל), ו־npm i puppeteer-core@23 בתיקייה tests/chrome
const { spawnSync } = require('child_process')
const path = require('path')
const src = path.join(__dirname, '..')
const html = path.join(src, 'KtavYad.html')
const py = process.platform === 'win32' ? 'python' : 'python3'
const run = (cmd, args, cwd) => {
  const r = spawnSync(cmd, args, { cwd, stdio: 'inherit' })
  if (r.status !== 0) process.exit(r.status ?? 1)
}
run(py, ['build.py', html], src)
if (process.platform === 'win32' && !process.env.CHROME) {
  const def = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
  if (require('fs').existsSync(def)) process.env.CHROME = def
}
run(process.execPath, ['run-all.js', html, ...process.argv.slice(2)], path.join(src, '..', 'tests', 'chrome'))
