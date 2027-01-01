// מנוע החיפוש המשותף, ב־Node בלבד: בלי דפדפן ובלי עורך. ההתאמה במסמך עצמו נבדקת ב־v392w
const path = require('path'),
  { pathToFileURL } = require('url')
const load = name =>
  import(pathToFileURL(path.join(__dirname, '..', '..', 'source', 'src', 'shared', name + '.js')).href)
;(async () => {
  const { NOTE, FIELD, GRAPHIC, hasCode, plainPattern, wildItems, wildNeeds, replacementParts } =
      await load('findcodes'),
    { wildMatcher } = await load('findwild'),
    { wordFinder } = await load('findforms')
  const text = `אב 12${NOTE} גד\rהו${FIELD}\tזח${GRAPHIC} abc`
  const all = next => {
    const out = []
    for (let m, from = 0; from <= text.length && (m = next(from)); from = Math.max(m[1], m[0] + 1))
      out.push(text.slice(...m))
    return out
  }
  const plain = q => {
    const re = new RegExp(
      plainPattern(q, s => s),
      'gu'
    )
    return all(from => {
      re.lastIndex = from
      const m = re.exec(text)
      return m && [m.index, m.index + m[0].length]
    })
  }
  const wild = q => {
    try {
      const next = wildMatcher(wildItems(q))
      return all(from => next(text, from)?.[0])
    } catch (e) {
      return e.message
    }
  }
  const words = (t, q, o) => wordFinder(q, o)(t).map(([a, b]) => t.slice(a, b))
  const table = (list, f) => Object.fromEntries(list.map(q => [q, f(q)]))
  console.log(
    JSON.stringify(
      {
        codes: table(['^p', '^f', '^d', '^g', '^#^#', '^t', '^w', 'ב^w1', '^u1490', '^13', 'אב'], plain),
        hasCode: table(['אב', '^p', 'א^^ב', '^a', '^'], hasCode),
        wild: table(['[א-ת]{2}', '<[0-9]@>', '^f*^13', '^d?', '[!א-ת]{3,}', '(א', '[ב-א]', 'א{'], wild),
        needs: table(['אב*גד', '[אב]גד', 'א{0,1}'], wildNeeds),
        replace: table(['א^p\\1', '^&^t', '^c', '^^'], q => replacementParts(q, true)),
        forms: words('ספר הספרים ספרי ספק וספרו', 'ספר', { forms: true }),
        sounds: words('טלה תלה תלא', 'תלה', { sounds: true }),
        english: words('walk walked walking talk', 'walk', { forms: true })
      },
      null,
      1
    )
  )
})()
