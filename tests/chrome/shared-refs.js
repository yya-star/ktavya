// מראי מקומות (source/src/shared/sourcerefs.js), ב־Node בלבד: הדוגמאות שב־tests/shared/source-refs.json, הסדר של הרשימה, וחיבור גדול
const fs = require('fs'),
  path = require('path'),
  { pathToFileURL } = require('url')
const root = path.join(__dirname, '..')
;(async () => {
  const S = await import(pathToFileURL(path.join(root, '..', 'source', 'src', 'shared', 'sourcerefs.js')).href)
  const { cases } = JSON.parse(fs.readFileSync(path.join(root, 'shared', 'source-refs.json'), 'utf8'))
  const o = { cases: cases.length, wrong: [] }
  for (const { text, want } of cases) {
    const got = S.sourcesIn(text).map(s => s.name + '|' + s.place)
    if (JSON.stringify(got) !== JSON.stringify(want)) o.wrong.push([text, got])
  }
  const list = S.collectSources(['שבת ל ע״א, שבת ב ע״ב', 'יואל א, ב ענף בראשית ט, א', 'שבת ב ע״ב, או״ח סימן ב'])
  o.list = list.map(b =>
    [b.kind, b.name, ...b.places.map(p => p.place + ' ' + p.at.map(x => x.text).join())].join(' · ')
  )
  const started = Date.now()
  o.many = S.collectSources(Array(4000).fill('ענף ועלה ירוק ושורש '.repeat(20) + '(ברכות ב.)'))[0].places[0].at.length
  o.quick = Date.now() - started < 4000
  console.log(JSON.stringify(o, null, 1))
})()
