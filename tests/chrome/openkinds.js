// בתוכנה המותקנת "פתיחת קובץ" ו"פתח באמצעות" מקבלים את כל הסוגים שהעורך מכיר (io/fileops/foreign.js). Node, בלי דפדפן
const fs = require('fs'),
  path = require('path')
const source = path.join(__dirname, '..', '..', 'source'),
  read = name => fs.readFileSync(path.join(source, name), 'utf8')
const editor = read('src/io/fileops/foreign.js'),
  host = read('windows-wails/host.go'),
  main = read('windows-wails/main_windows.go')
const list = (text, pattern) => (text.match(pattern)?.[1].match(/\.\w+/g) || []).sort()
const known = [...list(editor, /READABLE = '([^']+)'/), ...list(editor, /OPENABLE = READABLE \+ '([^']+)'/)].sort(),
  accepted = list(host, /openKinds = \[\]string\{([^}]*)\}/)
console.log(
  JSON.stringify(
    {
      known: known.length,
      missing: known.filter(x => !accepted.includes(x)),
      extra: accepted.filter(x => !known.includes(x)),
      // חלון הבחירה של Windows מציג את אותה רשימה
      dialog: /AddFilter\("מסמכים", openFilter\(\)\)/.test(main)
    },
    null,
    1
  )
)
