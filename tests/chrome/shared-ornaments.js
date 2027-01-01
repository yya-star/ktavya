// העיטורים (source/src/shared/ornaments), ב־Node בלבד: כל עיטור שמוצע לבחירה מצויר כ־SVG, בשני גדלים ובצבע שנבחר
const path = require('path'),
  crypto = require('crypto'),
  { pathToFileURL } = require('url')
const load = name =>
  import(pathToFileURL(path.join(__dirname, '..', '..', 'source', 'src', 'shared', 'ornaments', name)).href)
;(async () => {
  const { choices, lookSvg, ornamentSvg } = await load('draw.js'),
    { ornamentProblems } = await load('format.js'),
    { ORNAMENTS } = await load('registry.js')
  const all = choices(),
    o = { kinds: {}, bad: [], problems: ORNAMENTS.flatMap(ornamentProblems) },
    sum = crypto.createHash('sha256')
  for (const { id, kind } of all) {
    o.kinds[kind] = (o.kinds[kind] || 0) + 1
    const look = kind === 'head' || kind === 'cap'
    for (const [w, h] of [
      [120, 180],
      [60, 40]
    ]) {
      const ink = { color: '#123456' },
        svg = look ? lookSvg(kind, id, { w, h: h / 4, letter: 6 }, ink) : ornamentSvg(id, { w, h }, ink)
      sum.update(svg || '')
      // מספרים תקינים בלבד, ולפחות צורה אחת בצבע שנבחר או בגוון שלו
      if (!svg || /NaN|undefined|Infinity/.test(svg) || !/<path [^>]*d="M[^"]+"/.test(svg)) o.bad.push([id, w])
      if (!svg?.includes('#123456')) o.bad.push([id, 'color'])
    }
  }
  o.twice = all.length - new Set(all.map(x => x.kind + x.id)).size
  o.unknown = [ornamentSvg('no-such', { w: 10, h: 10 }), lookSvg('cap', 'no-such', { w: 10, h: 10, letter: 4 })]
  o.drawing = sum.digest('hex').slice(0, 16)
  console.log(JSON.stringify(o, null, 1))
})()
