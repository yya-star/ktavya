// מנוע החיפוש המשותף, ב־Node בלבד: החיפושים שב־tests/shared/find-cases.json, בתווים של רושם ובתווים של שתי התוכנות האחרות
const fs = require('fs'),
  path = require('path'),
  { pathToFileURL } = require('url')
const root = path.join(__dirname, '..', '..')
const load = name => import(pathToFileURL(path.join(root, 'source', 'src', 'shared', name + '.js')).href)
const cases = JSON.parse(fs.readFileSync(path.join(root, 'tests', 'shared', 'find-cases.json'), 'utf8'))
const APPS = {
  roshem: { note: '\ufffc', graphic: '\ue002', field: '\ue001' },
  office: { note: '\u0002', graphic: '\ufffc' }
}
;(async () => {
  const { textFinder, patternProblem, hasCode } = await load('findtext'),
    { replacementParts } = await load('findcodes')
  const o = {}
  for (const [app, chars] of Object.entries(APPS)) {
    let ran = 0
    const wrong = [],
      put = s => s.replace(/①/g, chars.note).replace(/②/g, chars.graphic).replace(/③/g, chars.field)
    const check = (marked, q, opts, groups) => {
      if (marked.includes('③') && !chars.field) return
      const want = put(marked),
        text = want.replace(/[⟦⟧]/g, ''),
        find = textFinder(put(q), { nikud: true, ...opts }, chars),
        hits = find ? find(text) : []
      let got = '',
        at = 0
      for (const h of hits) {
        got += text.slice(at, h.from) + '⟦' + text.slice(h.from, h.to) + '⟧'
        at = h.to
      }
      got += text.slice(at)
      const parts = groups && hits[0]?.groups.map(g => g && text.slice(...g))
      ran++
      if (got !== want || (groups && JSON.stringify(parts) !== JSON.stringify(groups.map(g => g && put(g)))))
        wrong.push([q, opts, want, got, parts])
    }
    for (const [text, q] of cases.codes) {
      check(text, q, {})
      check(text, q, { wild: true })
      if (!text.includes('③') && !hasCode(q, chars)) wrong.push([q, 'לא זוהה כקוד'])
    }
    for (const [text, q, opts] of cases.search) check(text, q, opts)
    for (const [text, q, opts] of cases.wild) check(text, q, { wild: true, ...opts })
    for (const [text, q, groups] of cases.groups) check(text, q, { wild: true }, groups)
    for (const [q, message] of cases.problems) {
      ran++
      const got = patternProblem(q, { wild: true }, chars)
      if (got !== message) wrong.push([q, message, got])
    }
    // קוד של תו שאין בתוכנה אינו קוד: בחיפוש רגיל הוא הטקסט שנכתב, ובתווים כלליים מוצג הסבר
    o[app] = { ran, wrong, field: [hasCode('^d', chars), patternProblem('^d', { wild: true }, chars)] }
  }
  const list = JSON.stringify(cases.codes)
  o.untested = 'pltmnbs~-=+%vxzfedg#$^?w'.split('').filter(c => !list.includes(`"^${c}"`))
  o.replace = Object.fromEntries(['א^p\\1', '^&^t', '^c', '^^'].map(q => [q, replacementParts(q, true)]))
  console.log(JSON.stringify(o, null, 1))
})()
