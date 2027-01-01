// הגדרות העימוד נפרדות מהמנוע (docs/layout-look.md), ב־Node בלבד: שום קובץ של מנוע לא קורא העדפות – הן מגיעות אליו רק
// מ־layout/rules.js – ומה שהמשתמש רואה בכל הגדרה ובכל כלל כתוב במסמך
const fs = require('fs'),
  path = require('path'),
  { pathToFileURL } = require('url')
const root = path.join(__dirname, '..', '..'),
  layout = path.join(root, 'source', 'src', 'layout'),
  read = (...at) => fs.readFileSync(path.join(root, ...at), 'utf8')
;(async () => {
  const files = fs
    .readdirSync(layout, { recursive: true })
    .map(f => String(f).replaceAll('\\', '/'))
    .filter(f => f.endsWith('.js'))
  const items = path.join(root, 'source', 'src', 'ui', 'dialogs', 'settings', 'layoutitems.js')
  const { LAYOUT_ITEMS, SECTION_FIELDS } = await import(pathToFileURL(items).href)
  const rules = [...read('source', 'src', 'layout', 'rules.js').matchAll(/@property \{[^}]+\} (\w+)/g)].map(m => m[1])
  const known = new Set([...Object.values(LAYOUT_ITEMS).flatMap(x => x.keys), ...SECTION_FIELDS, ...rules])
  // העמודה הראשונה בכל טבלה
  const written = new Set(
    [...read('docs', 'layout-look.md').matchAll(/^\| (`.+?) \|/gm)].flatMap(m =>
      [...m[1].matchAll(/`([^`]+)`/g)].map(x => x[1])
    )
  )
  console.log(
    JSON.stringify({
      enough: files.length > 40 && known.size > 80 && rules.length > 10,
      readPrefs: files
        .filter(f => /ctx\/prefs\.js|userPrefs/.test(fs.readFileSync(path.join(layout, f), 'utf8')))
        .sort(),
      notWritten: [...known].filter(k => !written.has(k)),
      unknown: [...written].filter(k => !known.has(k))
    })
  )
})()
