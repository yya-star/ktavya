// טורים שנגמרים באותו קו, בכל תבנית: כמה מאזורי הטורים שווים, והפרש שנשאר – לכל היותר שורה אחת. בלי שורה שחורגת
// מהטור, והרווחים בין המילים בגבולות. "יישור טורי הגוף" כבוי – כמו קודם
const { app } = await import('ky/src/ctx.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const model = await import('ky/src/doc/model.js')
const { layoutDocument } = await import('ky/src/layout/layout.js')
await Promise.all([...document.fonts].map(f => f.load().catch(() => {})))
const { prefs } = app,
  was = { ...prefs }
let seed = 5
const upTo = n => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * n)
}
const VOC = 'המחבר כותב במחברת קטע לדוגמה ובשוליים מצרף הערה קצרה המבהירה את סדר הדברים'.split(' '),
  words = n => Array.from({ length: n }, () => VOC[upTo(VOC.length)]).join(' ')
const blocks = []
for (let i = 0; i < 70; i++) {
  if (i % 9 === 0) blocks.push(S.nodes.heading.create({ id: 'h' + i, level: 2 }, S.text('סימן ' + i)))
  const parts = [S.text(words(15 + upTo(70)) + ' ')]
  for (const sys of ['s1', 's2', 's3', 's4'])
    if (upTo(10) < 4)
      parts.push(
        S.nodes.note.create({ id: 'n' + i + sys, sys }, S.text(words(4 + upTo(45)))),
        S.text(' ' + words(4) + ' ')
      )
  blocks.push(S.nodes.paragraph.create({ id: 'p' + i }, parts))
}
const doc = S.nodes.doc.create(null, blocks),
  host = document.createElement('div'),
  out = document.createElement('div')
host.style.cssText = 'position:absolute;left:-30000px'
out.style.cssText = 'position:absolute;top:0;left:0'
document.body.append(host, out)
const measure = async (tpl, columns, align) => {
  const meta = model.newDocMeta('א')
  model.switchTemplate(meta, tpl)
  if (columns > 1) meta.layout.body.columns = columns
  if (align != null) meta.layout.body.alignCols = align
  const r = await layoutDocument(doc, meta, host, out, {}),
    got = { even: 0, areas: 0, most: 0, wide: 0 }
  for (const row of r.pages.flatMap(p => [...p.querySelectorAll('.ln-cols, .flow-ncols')])) {
    const cols = [...row.children].map(c => [...c.querySelectorAll('.ln')])
    if (cols.length < 2 || cols.some(c => !c.length)) continue
    const ends = cols.map(c => c.at(-1).getBoundingClientRect()),
      off = (Math.max(...ends.map(b => b.bottom)) - Math.min(...ends.map(b => b.bottom))) / ends[0].height
    got.areas++
    if (off < 0.06) got.even++
    got.most = Math.max(got.most, off)
    for (const c of cols.flat()) if (c.scrollWidth > c.clientWidth + 1) got.wide++
  }
  const spaces = [...out.querySelectorAll('.flow-ncols .flow-note[style*="word-spacing"]')].map(e => {
    const cs = getComputedStyle(e)
    return Math.abs(parseFloat(cs.wordSpacing)) / parseFloat(cs.fontSize)
  })
  return { ...got, most: got.most < 1.15, spaces: Math.max(0, ...spaces) < 0.08 }
}
const o = {}
try {
  Object.assign(prefs, { layoutEngine: 'lines', linesSides: 'on', bookFill: 'on', noteGaps: 'on', bookSides: 'on' })
  delete prefs.bookColAlign
  for (const [tpl, columns] of [
    ['regular', 2],
    ['regular', 3],
    ['classic', 1],
    ['sa', 1],
    ['gemara', 1]
  ])
    o[tpl + columns] = await measure(tpl, columns)
  o.off = await measure('classic', 1, false)
} finally {
  host.remove()
  out.remove()
  for (const k of Object.keys(prefs)) if (!(k in was)) delete prefs[k]
  Object.assign(prefs, was)
}
return o
