// הפריטים של המשתמש (source/src/shared/useritems.js), ב־Node בלבד: כל קובצי הדוגמה נקראים כמו שכתוב ב־tests/shared/user-items.json,
// ושינוי ושמירה לא מאבדים שדות שלא מכירים
const fs = require('fs'),
  path = require('path'),
  { pathToFileURL } = require('url')
const root = path.join(__dirname, '..')
;(async () => {
  const S = await import(pathToFileURL(path.join(root, '..', 'source', 'src', 'shared', 'useritems.js')).href)
  const { files: examples } = JSON.parse(fs.readFileSync(path.join(root, 'shared', 'user-items.json'), 'utf8'))
  const o = { states: {}, wrong: [], lost: [] }
  const at = (item, where) => where.split('.').reduce((x, k) => x?.[k], item)
  for (const f of examples) {
    const read = S.readItem('\ufeff' + (f.text ?? JSON.stringify(f.item)))
    o.states[f.state] = (o.states[f.state] || 0) + 1
    if (read.state !== f.state) o.wrong.push(f.name)
    if (read.state !== 'ok') continue
    const again = S.readItem(S.writeItem(S.changeItem(read.item, { name: 'שם חדש', data: {} })))
    for (const k of f.keeps || []) if (at(again.item, k) !== at(f.item, k)) o.lost.push(k)
    if (again.item.name !== 'שם חדש' || JSON.stringify(again.item.data) !== JSON.stringify(f.item.data))
      o.lost.push(f.name)
  }
  const made = S.newItem('search', 'u1', 'א', { find: 'ענף', replace: 'עלה' })
  o.dropped = Object.keys(S.changeItem(made, { data: { replace: undefined } }).data)
  o.options = [S.itemOptions({ nikud: true, word: false, regex: true }), S.itemOptions({}) ?? null]
  o.bad = [{ id: '../x' }, { v: 0 }, { v: 1.5 }, { name: ' ' }, { data: null }, { data: { find: 5 } }].map(
    x => S.readItem(JSON.stringify({ ...made, ...x })).state
  )
  console.log(JSON.stringify(o, null, 1))
})()
