// מנוע העימוד לא קורא העדפות: כל מה שנוגע למראה מגיע אליו מ־layout/rules.js. בדיקה על קוד המקור, ב־Node בלבד
const fs = require('fs'),
  path = require('path')
const root = path.join(__dirname, '..', '..', 'source', 'src', 'layout')
const files = fs
  .readdirSync(root, { recursive: true })
  .map(f => String(f).replaceAll('\\', '/'))
  .filter(f => f.endsWith('.js'))
console.log(
  JSON.stringify({
    enough: files.length > 40,
    readPrefs: files.filter(f => /ctx\/prefs\.js|userPrefs/.test(fs.readFileSync(path.join(root, f), 'utf8'))).sort()
  })
)
