// הרחבת המקום של כותרות הצד בגרירה על הדף: הידית מופיעה רק ליד הגבול, הגרירה משנה את השוליים, וביטול אחד מחזיר
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')
const M = await import('ky/src/doc/model.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { isSideHead, setSideConf } = await import('ky/src/doc/notelook.js')
const { runCommand } = await import('ky/src/commands.js')
const wait = ms => new Promise(r => setTimeout(r, ms))
const N = S.nodes,
  out = {},
  paper = document.querySelector('.paper')
const open = async (heads, change = () => {}) => {
  const meta = M.newDocMeta('כותרות צד'),
    side = meta.systems.find(isSideHead).id
  change(meta)
  const note = i => N.note.create({ id: 'h' + i, sys: side }, S.text('גשר ועץ ושדה ירוק'))
  const paras = Array.from({ length: 16 }, (_, i) =>
    N.paragraph.create({ id: 'p' + i }, [...(heads ? [note(i)] : []), S.text('ענן קשת נחל ירח '.repeat(40))])
  )
  F.addTab(F.makeTab(N.doc.create(null, paras), meta))
  await wait(1200)
}
const line = () => paper.querySelector('.pw-side-edge'),
  page = () => [app.meta.layout.page.inner, app.meta.layout.page.outer],
  mouse = (target, type, x, y, buttons = 0) =>
    target.dispatchEvent(
      new MouseEvent(type, {
        bubbles: true,
        cancelable: true,
        clientX: x,
        clientY: y,
        buttons
      })
    ),
  px = mm => ((mm * 96) / 25.4) * app.pageWrite.ratio()
/** קצה הטקסט בעמוד הראשון או השני, בצד שבו כותרות הצד */
const spot = (k = 0) => {
  const text = app.view.dom.firstElementChild.getBoundingClientRect(),
    left = app.pageWrite.sideLeftAt(
      (app.pageWrite.pageTop(k) + 200 - paper.getBoundingClientRect().top) / app.pageWrite.ratio()
    )
  return { left, x: left ? text.left : text.right, y: app.pageWrite.pageTop(k) + 200 }
}
const drag = async (mm, k = 0, last = 'mouseup') => {
  const { left, x, y } = spot(k),
    into = left ? -4 : 4,
    to = x + into + px(mm) * (left ? 1 : -1)
  mouse(paper, 'mousemove', x + into, y)
  const seen = [!line().hidden, line().dataset.side, line().textContent]
  mouse(line(), 'mousedown', x + into, y, 1)
  mouse(window, 'mousemove', to, y, 1)
  seen.push(line().textContent)
  if (last === 'Escape') window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
  else mouse(window, last, to, y)
  await wait(900)
  return [...seen, line().hidden, page()]
}

await open(true)
const { x, y } = spot()
out.start = page()
mouse(paper, 'mousemove', x - 30, y)
out.inText = !line().hidden
mouse(paper, 'mousemove', x + 30, y)
out.inMargin = !line().hidden
const before = JSON.stringify(app.meta.layout),
  head = () => Math.round(document.querySelector('.pw-side').getBoundingClientRect().width),
  narrow = head()
out.drag = await drag(12)
out.wider = head() > narrow
out.textEdge = Math.round(x - spot().x) === Math.round(px(12))
runCommand('undo')
await wait(900)
out.undone = [page(), JSON.stringify(app.meta.layout) === before]
out.escape = await drag(12, 0, 'Escape')
out.most = await drag(200)
runCommand('undo')
await wait(600)
out.least = await drag(-60)

// לקריאה בלבד אין ידית
const { setFinal } = await import('ky/src/editor/finaldoc.js')
setFinal(true)
await wait(300)
const shut = spot()
mouse(paper, 'mousemove', shut.x + (shut.left ? -4 : 4), shut.y)
out.readOnly = !line().hidden
setFinal(false)
// בצד שמאל
await open(true, meta => setSideConf(meta, { side: 'left' }))
out.left = await drag(10)
// שוליים מראה, בעמוד השני
await open(true, meta => {
  meta.layout.page.mirror = true
  setSideConf(meta, { side: 'outer' })
})
out.pages = app.pageWrite.pages.length > 1
out.mirror = [await drag(10), await drag(-5, 1)]
// בפריסת הדפסה הצד מתחלף מעמוד לעמוד
await open(true, meta => {
  meta.settings.printLayout = true
  meta.layout.page.mirror = true
  setSideConf(meta, { side: 'outer' })
})
out.print = [await drag(10), await drag(-5, 1)]
// בלי כותרות צד אין ידית
await open(false)
const at = spot()
mouse(paper, 'mousemove', at.x + 4, at.y)
out.without = !line().hidden
return out
