// שורת גוף, ביאור רציף וחישוב שארית: הכיווץ מוגבל גם לפי רווח פנימי במילה.
const { app } = await import('ky/src/ctx.js')
const { Measure } = await import('ky/src/layout/lines/measure.js')
const { Stream } = await import('ky/src/layout/lines/notes.js')
const { layoutDocument } = await import('ky/src/layout/layout.js')
const { newDocMeta, templateLayout } = await import('ky/src/doc/model.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const m = new Measure(document.body, 90)
m.shrink = true
m.posAt = (b, at) => at
m.lineOf = () => ({})
const b = {
  text: 'אב גד',
  size: 5,
  chain: 1,
  style: { sides: 0, indent: 0, align: 'justify', space: 10 },
  seg: [
    { from: 0, to: 3, w: 40, hyphen: 0, sp: 10 },
    { from: 3, to: 5, w: 41.5, hyphen: 0, sp: 0 }
  ]
}
const stream = () => new Stream([b], m, 90)
const out = {
  ordinary: m.lineFrom(b, 0, 90).next === 2 && stream().fill(0, 0).end.n === 1 && stream().oneLeft(0, 0)
}
b.seg[1].innerSpace = 3
out.bound = m.lineFrom(b, 0, 90).next === 1 && stream().fill(0, 0).end.l === 1 && !stream().oneLeft(0, 0)
delete b.seg[1].innerSpace
b.seg[0].innerSpace = 3
out.priorBound = m.lineFrom(b, 0, 90).next === 1 && stream().fill(0, 0).end.l === 1 && !stream().oneLeft(0, 0)
const long = {
  text: 'אבגד',
  seg: [{ from: 0, end: 4, to: 4, w: 80, sp: 0, fixed: true, innerSpace: 3 }],
  runs: [{ start: 0, len: 4, style: { start: 0, end: 0, style: { width: () => 20 } } }]
}
m.splitLong(long, 40)
out.split = long.seg.length === 4 && long.seg.every(x => x.fixed && x.innerSpace === 3)

// בדפדפן: רווח קשיח ב-5 נקודות בין רווחים רגילים. יש עדיין שורות מכווצות, אבל אף רווח קשיח
// נראה אינו יורד מ-80% מרוחבו ללא כיווץ (סטיית עיגול אחת של הדפדפן).
const div = css => {
  const e = document.createElement('div')
  e.style.cssText = css
  document.body.append(e)
  return e
}
const measure = div('position:absolute;left:-30000px;top:0'),
  target = div('position:absolute;left:0;top:0;z-index:99999')
const { prefs } = app,
  was = { ...prefs }
await Promise.all([...document.fonts].map(f => f.load().catch(() => {})))
const small = S.marks.size.create({ pt: 5 })
const words = 'המחבר כותב במחברת קטע לדוגמה ובשוליים מצרף הערה קצרה'.split(' ')
const content = (i, count) =>
  Array.from({ length: count }, (_, j) => [
    S.text(words[(i + j) % words.length] + ' '),
    S.text('א\u00a0ב', [small]),
    S.text(' ' + words[(i * 3 + j * 2) % words.length] + ' ')
  ]).flat()
const doc = S.nodes.doc.create(
  null,
  Array.from({ length: 32 }, (_, i) => S.nodes.paragraph.create({ id: 'p' + i }, content(i, 20)))
)
const notes = S.nodes.doc.create(
  null,
  Array.from({ length: 24 }, (_, i) =>
    S.nodes.paragraph.create({ id: 'p' + i }, [
      S.text('המחבר כותב במחברת '),
      S.nodes.note.create({ id: 'n' + i, sys: 's1' }, content(i, 13)),
      S.text(' ומוסיף הערה קצרה.')
    ])
  )
)
const run = (state, meta, source, reuse = {}) => {
  Object.assign(prefs, { layoutEngine: 'lines', spaceShrink: state })
  target.replaceChildren()
  return layoutDocument(source, meta, measure, target, { reuse })
}
const plainText = r => {
  const map = new Map()
  for (const p of r.pages)
    for (const e of p.querySelectorAll('.flow-piece[data-flow-id]')) {
      const list = map.get(e.dataset.flowId) || []
      list.push([+e.dataset.from, e.textContent])
      map.set(e.dataset.flowId, list)
    }
  return JSON.stringify(
    [...map]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([id, list]) => [
        id,
        list
          .sort((a, b) => a[0] - b[0])
          .map(x => x[1])
          .join('')
          .replace(/[ \t\n\r]+/g, ' ')
          .trim()
      ])
  )
}
const pageOfMarks = r => {
  const first = new Map(),
    marks = new Map()
  r.pages.forEach((p, i) => {
    p.querySelectorAll('.flow-piece[data-flow-id]').forEach(e => {
      if (!first.has(e.dataset.flowId)) first.set(e.dataset.flowId, i)
    })
    p.querySelectorAll('.nmark[data-nid]').forEach(e => marks.set(e.dataset.nid, i))
  })
  return [...marks].every(([id, i]) => !first.has(id) || first.get(id) <= i)
}
const html = r => r.pages.map(p => p.outerHTML).join('')
const range = document.createRange()
const check = (r, runIn) => {
  let checked = 0,
    bad = 0,
    squeezed = 0,
    min = 1
  for (const p of r.pages)
    for (const ln of p.querySelectorAll(runIn ? '.ln.run' : '.ln:not(.run)')) {
      const holders = runIn
        ? [...ln.querySelectorAll('.runin > [style*="word-spacing"]')]
        : ln.style.wordSpacing
          ? [ln]
          : []
      if (!holders.length) continue
      squeezed++
      const spaces = []
      const walker = document.createTreeWalker(ln, 4)
      for (let n; (n = walker.nextNode());)
        for (let i = 0; i < n.data.length; i++)
          if (n.data[i] === '\u00a0') {
            range.setStart(n, i)
            range.setEnd(n, i + 1)
            spaces.push({ n, i, actual: range.getBoundingClientRect().width })
          }
      if (!spaces.length) continue
      const original = ln.getAttribute('style')
      const styles = holders.map(h => h.getAttribute('style'))
      ln.style.textAlign = 'start'
      ln.style.textAlignLast = 'start'
      // כל הבלוקים במבחן ללא ריווח ידני, לכן ערך 0 הוא אותו גופן ורווח טבעי.
      holders.forEach(h => (h.style.wordSpacing = '0px'))
      for (const { n, i, actual } of spaces) {
        range.setStart(n, i)
        range.setEnd(n, i + 1)
        const normal = range.getBoundingClientRect().width
        if (!normal) continue
        checked++
        min = Math.min(min, actual / normal)
        if (actual < 0.8 * normal - 1 / 64) bad++
      }
      holders.forEach((h, i) => h.setAttribute('style', styles[i]))
      ln.setAttribute('style', original)
    }
  if (window.V) console.log('shrink bound', { runIn, checked, bad, squeezed, min })
  return { checked: checked > 0, squeezed: squeezed > 0, withinBound: bad === 0 }
}
for (const [name, tpl, source, runIn] of [
  ['body', 'regular', doc, false],
  ['notes', 'mb', notes, true]
]) {
  const meta = newDocMeta('ב')
  meta.layout = templateLayout(tpl, meta.systems)
  Object.assign(meta.layout.page, { size: 'custom', w: 145 })
  if (!runIn) meta.layout.sections.forEach(s => (s.runIn = false))
  const reuse = {}
  const off = await run('off', meta, source, reuse)
  const original = html(off),
    text = plainText(off)
  const on = await run('on', meta, source, reuse)
  const result = check(on, runIn)
  out[name] = {
    ...result,
    engine: on.engine,
    text: plainText(on) === text,
    marks: pageOfMarks(on),
    restore: html(await run('off', meta, source, reuse)) === original
  }
}
Object.assign(prefs, was)
measure.remove()
target.remove()
return out
