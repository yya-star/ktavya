const complete = {}
for (const engine of ['book', 'lines']) {
  const { app } = await import('ky/src/ctx.js'),
    F = await import('ky/src/io/fileops.js'),
    { schema: S } = await import('ky/src/doc/schema.js'),
    M = await import('ky/src/doc/model.js'),
    { newId } = await import('ky/src/util.js')
  const wait = ms => new Promise(r => setTimeout(r, ms))
  app.ui.setView('write')
  Object.assign(app.prefs, {
    paneScope: 'visibleBig',
    paneRefresh: 'auto',
    layoutEngine: engine,
    newDocLayout: 'torani'
  })
  const meta = M.newDocMeta('probe')
  meta.settings.printLayout = false
  const paras = Array.from({ length: 360 }, (_, i) =>
    S.nodes.paragraph.create(
      { id: newId() },
      S.text('פסקה ' + i + ' ' + 'טקסט לבדיקת העימוד החלקי בחלונית. '.repeat(9))
    )
  )
  paras.push(S.nodes.paragraph.create({ id: newId() }, S.text('סוףמוכח')))
  F.addTab(F.makeTab(S.nodes.doc.create(null, paras), meta))
  app.ui.setView('split')
  const st = app.pv.state
  await wait(1600)
  while (st.running) await wait(80)
  const before = { pages: st.result?.pages.length, partial: st.partial, size: app.view.state.doc.content.size }
  const v = app.view
  v.dispatch(v.state.tr.insertText('א', 3, 4))
  const test = async () => {
    const into = document.createElement('div')
    let r = await app.pv.print({ into })
    return {
      count: r?.count,
      partial: st.partial,
      end: into.textContent.includes('סוףמוכח'),
      sheets: into.querySelectorAll('.page').length,
      actual: st.result?.engine,
      issues: st.result?.issues?.length,
      converged: st.result?.timing?.converged,
      fallback: st.result?.fallback
    }
  }
  const first = await test(),
    second = await test()
  app.prefs.paneScope = 'all'
  const all = await test()

  complete[engine] = [first, second, all].every(
    t =>
      (engine === 'lines' ? t.actual === 'lines' : t.actual !== 'lines') &&
      t.count > 3 &&
      t.count === all.count &&
      t.sheets === t.count &&
      t.end &&
      !t.partial &&
      !t.fallback
  )
  if (engine === 'book') complete.preview = !!before.partial && before.pages < first.count
}
return complete
