// מנוע השורות – משנה ברורה: זוג ביאורים, המשך לרוחב מלא מהשורה הצרה המלאה, ומדור יחיד בעמוד
const { app } = await import('ky/src/ctx.js')
const { layoutDocument } = await import('ky/src/layout/layout.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const o = {}
const host = css => {
  const e = document.createElement('div')
  e.style.cssText = css
  document.body.append(e)
  return e
}
const measure = host('position:absolute;left:-30000px;top:0'),
  out = host('position:absolute;left:0;top:0;z-index:99999;background:#888')
let seed = 9
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const voc = 'המחבר כותב במחברת קטע לדוגמה ובשוליים מצרף הערה קצרה המבהירה את סדר הדברים (73) בְּרֵאשִׁ֖ית Word וכן'.split(' ')
const words = n => Array.from({ length: n }, () => voc[(rnd() * voc.length) | 0]).join(' ')
const note = (sys, n) => S.nodes.note.create({ id: newId('n'), sys }, S.text(words(n)))
const text = (n, systems) =>
  S.nodes.doc.create(
    null,
    Array.from({ length: n }, (_, i) =>
      S.nodes.paragraph.create({ id: newId() }, [
        S.text(words(25)),
        note(systems[0], 10 + ((i * 17) % 50)),
        S.text(' ' + words(20)),
        note(systems[i % systems.length], 12 + ((i * 11) % 30)),
        S.text(' ' + words(15))
      ])
    )
  )
const metaOf = change => {
  const m = newDocMeta('בדיקה')
  change?.(m)
  return m
}
const run = (engine, d, m) => {
  app.prefs.layoutEngine = engine
  return layoutDocument(d, m, measure, out, {})
}
const range = document.createRange()
const boxOf = el => {
  range.selectNodeContents(el)
  return range.getBoundingClientRect()
}
const plain = pages => pages.map(p => p.querySelector('.flow-frame').textContent.replace(/\s/g, '')).join('')
const lastLine = el => [...el.querySelectorAll('.ln')].at(-1)
const inPage = pages =>
  pages.every(p => {
    const f = p.querySelector('.flow-frame').getBoundingClientRect(),
      n = p.querySelector('.flow-notesbox')?.getBoundingClientRect(),
      low = Math.max(f.top, ...[...p.querySelectorAll('.flow-bodybox .ln')].map(l => l.getBoundingClientRect().bottom))
    return low <= (n?.top ?? f.bottom) + 1 && (!n || n.bottom <= f.bottom + 1)
  })
const starts = pages =>
  pages.every(p =>
    [...p.querySelectorAll('.flow-bodybox .nmark')].every(k =>
      p.querySelector('.flow-notesbox .flow-piece[data-flow-id="' + k.dataset.nid + '"][data-from="0"]')
    )
  )

const doc = text(40, ['s1', 's2', 's3'])
for (const both of [false, true]) {
  const m = metaOf(x => (x.layout.sections[1].runIn = both)),
    a = await run('book', doc, m),
    before = { n: a.pages.length, text: plain(a.pages).length }
  const b = await run('lines', doc, m),
    pairs = b.pages.filter(p => p.querySelector('.flow-pair')),
    wide = pairs.filter(p => p.querySelector('.flow-wide'))
  // הטור שממשיך: זה שבו נמצא הביאור הראשון של החלק הרחב, או הביאור שלפניו
  const cont = wide.map(p => {
    const first = p.querySelector('.flow-wide .flow-piece'),
      lanes = [...p.querySelector('.flow-pair').children]
    return { first, lane: lanes.find(l => l.querySelector('[data-flow-id="' + first.dataset.flowId + '"]')) }
  })
  const split = cont.filter(c => c.lane && c.first.dataset.from !== '0')
  o[both ? 'runIn' : 'default'] = {
    engine: b.engine === 'lines' && !b.fallback,
    pagesClose: Math.abs(before.n - b.pages.length) <= 1,
    text: before.text === plain(b.pages).length,
    inPage: inPage(b.pages),
    starts: starts(b.pages),
    pairs: pairs.length > 3,
    wide: wide.length > 2,
    titles: [...pairs[0].querySelectorAll('.flow-titles > *')].map(e => e.textContent).join(),
    // שני הטורים נגמרים באותו קו
    even: pairs.every(p => {
      const [x, y] = [...p.querySelector('.flow-pair').children].map(l => boxOf(lastLine(l)).bottom)
      return Math.abs(x - y) < 2.5
    }),
    // השורה הצרה שלפני המעבר לרוחב המלא מלאה עד הסוף, וההמשך מתחיל מהמילה שאחריה
    splits: split.length > 1,
    full: split.every(c => {
      const l = lastLine(c.lane)
      return Math.abs(boxOf(l).width - l.getBoundingClientRect().width) < 2
    }),
    next: split.every(
      c =>
        [...c.lane.querySelectorAll('[data-flow-id="' + c.first.dataset.flowId + '"]')].at(-1).dataset.to ===
        c.first.dataset.from
    )
  }
  // ביאור שנגמר בטור הצר, והבא אחריו ממשיך באותה שורה
  if (both) o.shared = b.pages.some(p => [...p.querySelectorAll('.flow-pair .ln.run')].some(l => l.children.length > 1))
}

// מדור אחד בלבד: שני טורים מאוזנים וכותרת באמצע; או לרוחב העמוד
const one = text(12, ['s1']),
  solo = await run('lines', one, metaOf())
o.solo = solo.pages.every(p => p.querySelector('.flow-ncols')?.children.length === 2 && !p.querySelector('.flow-pair'))
o.soloTitle = solo.pages[0].querySelector('.flow-titles').children.length
app.prefs.soloNotes = 'wide'
const wideOnly = await run('lines', one, metaOf())
o.soloWide = wideOnly.pages.every(p => p.querySelector('.flow-wide') && !p.querySelector('.flow-ncols'))
delete app.prefs.soloNotes

const fixed = await run(
  'lines',
  doc,
  metaOf(m => (m.layout.body.expand = false))
)
o.noExpand = !out.querySelector('.flow-wide') && inPage(fixed.pages)
const ratio = await run(
    'lines',
    doc,
    metaOf(m => (m.layout.body.pairRatio = 0.35))
  ),
  cols = [...out.querySelector('.flow-pair').children].map(l => l.getBoundingClientRect().width)
o.ratio = Math.abs(cols[0] / (cols[0] + cols[1]) - 0.35) < 0.01 && inPage(ratio.pages)
// המרווח בין שני הביאורים: 5 מ״מ, או לפי העימוד
const gapOf = async change => {
  const r = await run('lines', doc, metaOf(change)),
    [x, y] = [...out.querySelector('.flow-pair').children].map(l => l.getBoundingClientRect())
  return inPage(r.pages) && Math.round(((x.left - y.right) / 96) * 254) / 10
}
o.gap = [await gapOf(), await gapOf(m => (m.layout.body.pairGap = 8))]
// מפריד לכל מערכת מחליף את הקו הקבוע, ולא חוזר באמצע ביאור שממשיך לרוחב
await run(
  'lines',
  doc,
  metaOf(m => (m.systems[0].separator = 'full'))
)
o.rules = out.querySelector('.page').dataset.rule
o.rulesInWide = [...out.querySelectorAll('.flow-wide .flow-lane')].some(l => {
  const [a, b] = l.children
  return a.classList.contains('ln-rule') && b.querySelector('.flow-piece:not([data-from="0"])')
})
app.prefs.layoutEngine = 'book'
measure.remove()
out.remove()
return o
