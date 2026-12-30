// תכונה שהוסרה מהסגנון לא נשארת במדידה: העימוד אחרי ההסרה זהה לעימוד שלפני ההוספה, כשהעמודים מוצגים כל הזמן
const { app } = await import('ky/src/ctx.js')
const { example } = await import('ky/src/doc/examples.js')
const { editorHooks } = await import('ky/src/ctx/editor.js')
const F = await import('ky/src/io/fileops.js')
const wait = ms => new Promise(r => setTimeout(r, ms))
const result = {}
for (const engine of ['lines', 'book']) {
  app.prefs.layoutEngine = engine
  const { doc, meta } = example('mb-right')
  meta.settings.printLayout = false
  F.addTab(F.makeTab(doc, meta))
  app.ui.setView('split')
  await wait(300)
  const look = async () => {
    editorHooks.metaChanged?.()
    await app.pv.run(true)
    await wait(100)
    app.pv.drawAll?.()
    return app.pv.state.result.pages
      .map(p => [p.textContent, ...[...p.querySelectorAll('.flow-bodybox,.flow-notesbox')].map(x => x.offsetHeight)])
      .join('|')
  }
  const styles = Object.values(app.meta.styles.para)
  const clean = await look()
  const one = {}
  for (const [name, added] of Object.entries({
    track: { track: 60 },
    frame: { border: 'box', shade: '#eeeeee' }
  })) {
    const before = styles.map(st => ({ ...st }))
    for (const st of styles) Object.assign(st, added)
    const styled = await look()
    styles.forEach((st, i) => {
      for (const k of Object.keys(added)) delete st[k]
      Object.assign(st, before[i])
    })
    one[name] = { changed: styled !== clean, back: (await look()) === clean }
  }
  result[engine] = one
}
return result
