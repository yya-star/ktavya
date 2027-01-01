// הערות שהוקלדו ביד (source/src/shared/typednotes.js), ב־Node בלבד: כל הדוגמאות שב־tests/shared/typed-cases.json, וחיבור גדול בזמן סביר
const fs = require('fs'),
  path = require('path'),
  { pathToFileURL } = require('url')
const root = path.join(__dirname, '..')
;(async () => {
  const { findTyped } = await import(
    pathToFileURL(path.join(root, '..', 'source', 'src', 'shared', 'typednotes.js')).href
  )
  const { cases } = JSON.parse(fs.readFileSync(path.join(root, 'shared', 'typed-cases.json'), 'utf8'))
  const o = { cases: cases.length, wrong: [] }
  for (const { name, blocks, want } of cases) {
    const got = findTyped(blocks),
      pairs = got?.pairs.map(p => [p.mark.sign, p.mark.index, p.item.index, ...(p.unsure ? ['unsure'] : [])])
    const ok =
      JSON.stringify(pairs || null) === JSON.stringify(want?.pairs || null) &&
      (!want?.paras || JSON.stringify(got.pairs.map(p => p.item.paras.length)) === JSON.stringify(want.paras))
    if (!ok) o.wrong.push([name, pairs])
  }
  const many = 3000,
    text = Array.from({ length: many }, (_, i) => ({ text: `ענף (${i + 1}) ועלה` })),
    list = Array.from({ length: many }, (_, i) => ({ text: `(${i + 1}) הערה` })),
    started = Date.now()
  o.many = findTyped([...text, ...list])?.pairs.length
  o.quick = Date.now() - started < 5000
  console.log(JSON.stringify(o, null, 1))
})()
