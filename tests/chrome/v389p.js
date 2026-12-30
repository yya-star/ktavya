// התצוגה המקדימה ביוצר התבניות: קודם רק העמודים שמוצגים, ואחריהם שאר החיבור. העמודים שחושבו לבדם מתחילים באותו טקסט,
// עם אותם מספרי עמודים וביאורים, כמו בעימוד של החיבור השלם; ושינוי באמצע מפסיק את החישוב הקודם
const { app } = await import('ky/src/ctx.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const model = await import('ky/src/doc/model.js')
const { layoutDocument } = await import('ky/src/layout/layout.js')
const { makeTab, addTab } = await import('ky/src/io/fileops.js')
const { realPreview } = await import('ky/src/ui/dialogs/layoutreal.js')
const wait = ms => new Promise(r => setTimeout(r, ms))
const until = async (ok, ms = 20000) => {
  for (const end = Date.now() + ms; Date.now() < end; await wait(20)) if (ok()) return true
  return false
}
const { prefs } = app,
  was = { ...prefs }
Object.assign(prefs, { layoutEngine: 'lines', linesSides: 'on', bookFill: 'on', noteGaps: 'on' })
const VOC = 'המחבר כותב במחברת קטע לדוגמה ובשוליים מצרף הערה קצרה המבהירה את סדר הדברים'.split(' ')
const words = (n, k) => Array.from({ length: n }, (_, i) => VOC[(i * 7 + k) % VOC.length]).join(' ')
const blocks = []
for (let i = 0; i < 160; i++) {
  if (i % 20 === 0) blocks.push(S.nodes.heading.create({ id: 'h' + i, level: 2 }, S.text('סימן ' + (i / 20 + 1))))
  const parts = [S.text('פסקה ' + (i + 1) + '. ' + words(30 + (i % 5) * 14, i) + ' ')]
  for (const [k, sys] of ['s1', 's2', 's3'].entries())
    if ((i + k) % 2)
      parts.push(
        S.nodes.note.create({ id: 'n' + i + sys, sys }, S.text(words(12 + ((i * 5 + k) % 40), i + k))),
        S.text(' ' + words(9, i + k) + ' ')
      )
  blocks.push(S.nodes.paragraph.create({ id: 'p' + i }, parts))
}
const doc = S.nodes.doc.create(null, blocks),
  host = document.createElement('div'),
  out = document.createElement('div')
host.style.cssText = 'position:absolute;left:-30000px;top:0'
document.body.append(host)
const o = {}
const label = p => p.querySelector('.pnum')?.textContent,
  opening = p => p.querySelector('.flow-bodybox')?.textContent.slice(0, 40),
  sideOf = p => p.querySelector('.flow-frame').style.right,
  // הסימון של כל ביאור, לפי הביאור עצמו
  marks = els =>
    new Map(
      els.flatMap(p =>
        [...p.querySelectorAll('.flow-note')]
          .filter(e => e.querySelector('.sl'))
          .map(e => [e.dataset.nid, e.querySelector('.sl').textContent])
      )
    )
try {
  for (const tpl of ['regular', 'mb', 'gemara', 'friedman']) {
    const meta = model.newDocMeta('א')
    model.switchTemplate(meta, tpl)
    const full = await layoutDocument(doc, meta, host, out, {})
    const bad = [],
      reuse = {}
    for (const at of [0, 4, 10]) {
      if (!full.els[at + 1]) continue
      const start = at ? full.startOf(at) : null,
        before = at ? full.startOf(at - 2) : null,
        r = await layoutDocument(doc, meta, host, document.createElement('div'), {
          reuse,
          range: {
            from: before?.top || 0,
            to: Math.min(doc.childCount, (start?.top || 0) + 40),
            start,
            number: at,
            count: 2
          }
        })
      const exact = full.els[at],
        [page] = r.els,
        whole = marks(full.els),
        same = [
          label(page) === label(exact),
          sideOf(page) === sideOf(exact),
          // העמוד הראשון שמוצג הוא זה שבו נמצא הטקסט שפותח את העמוד
          page.querySelector('.flow-column').textContent.includes(opening(exact).slice(-25)),
          marks(r.els).size > 1 && [...marks(r.els)].every(([id, m]) => whole.get(id) === m)
        ]
      if (r.els.length !== 2 || r.window.short || same.includes(false))
        bad.push([at, r.els.length, r.window.short, same])
    }
    // קטע קצר מדי נמסר כחסר, והקטע האחרון של החיבור – כאחרון
    const n = full.els.length,
      tail = n - 2 - (n % 2),
      small = await layoutDocument(doc, meta, host, document.createElement('div'), {
        range: { from: 0, to: 3, start: null, number: 0, count: 2 }
      }),
      end = await layoutDocument(doc, meta, host, document.createElement('div'), {
        range: { from: full.startOf(tail).top, to: doc.childCount, start: full.startOf(tail), number: tail, count: 4 }
      })
    o[tpl] = [bad, small.window.short, end.window.last]
  }
  // המסך עצמו: עמודים מיד, מספר העמודים בסוף, מעבר לפני שהכול חושב, ושינוי באמצע
  const meta = model.newDocMeta('ב')
  model.switchTemplate(meta, 'mb')
  addTab(makeTab(doc, meta))
  await wait(400)
  const view = realPreview(),
    box = document.createElement('div'),
    status = () => view.el.querySelector('.lw-real-status').textContent,
    shown = () => view.el.querySelectorAll('.lw-real-row .page').length,
    [forward] = [...view.el.querySelectorAll('button')].filter(b => b.textContent === '›')
  box.style.width = '600px'
  box.append(view.el)
  document.body.append(box)
  const L = JSON.parse(JSON.stringify(app.meta.layout)),
    source = view.el.querySelector('select')
  view.update(L, 0)
  o.sample = await until(() => /מתוך \d+$/.test(status()))
  source.value = 'own'
  source.dispatchEvent(new Event('change'))
  o.first = [await until(() => status().includes('שאר החיבור')), shown()]
  forward.click()
  o.moved = [await until(() => status().startsWith('עמודים 3–4')), shown()]
  L.page.top += 6
  view.update(L, 0)
  // בעומס גם שאר החיבור יכול להסתיים בין בדיקה לבדיקה
  o.changed = await until(() => status().startsWith('עמודים 3–4'))
  o.whole = await until(() => /^עמודים 3–4 מתוך \d+$/.test(status()))
  L.page.top -= 6
  view.update(L, 0)
  await wait(30)
  L.page.top += 9
  view.update(L, 0)
  o.last = await until(() => /מתוך \d+$/.test(status()))
  o.top =
    view.el.querySelector('.flow-frame').style.top ===
    (await layoutDocument(doc, { ...app.meta, layout: L }, host, out, {})).els[2].querySelector('.flow-frame').style.top
  view.dispose()
  box.remove()
} finally {
  host.remove()
  for (const k of Object.keys(prefs)) if (!(k in was)) delete prefs[k]
  Object.assign(prefs, was)
}
return o
