// מפיק את מפת הקוד (docs/GUIDE.md, החלק האוטומטי): כל קובץ ב־src, גודלו, ושורת ההסבר הראשונה שלו.
// usage: node tools/code-map.js > /tmp/map.md   (מריצים בכל הפצה ומדביקים מתחת לכותרת "כל הקבצים")
const fs = require('fs'),
  path = require('path')
const root = path.join(__dirname, '..', 'src')
const rows = []
;(function walk(d) {
  for (const n of fs.readdirSync(d).sort()) {
    const p = path.join(d, n),
      st = fs.statSync(p)
    if (st.isDirectory()) {
      walk(p)
      continue
    }
    if (!/\.(js|css)$/.test(n)) continue
    const lines = fs.readFileSync(p, 'utf8').split('\n')
    const c =
      lines.map(l => l.trim()).find(l => /^(\/\/|\/\*)/.test(l) && !/@ts-check/.test(l) && !/^\/\/ \(חלק מ/.test(l)) ||
      ''
    const desc = c
      .replace(/^\/\/\s*|^\/\*+\s*|\s*\*\/$/g, '')
      .replace(/^=+\s*|\s*=+$/g, '')
      .replace(/\|/g, '\\|')
      .slice(0, 140)
    rows.push(`| ${path.relative(root, p)} | ${(st.size / 1024).toFixed(1)} | ${desc} |`)
  }
})(root)
console.log('| קובץ | KB | מה יש בו |\n|---|---|---|\n' + rows.join('\n'))
