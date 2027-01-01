// "מעבר אל › שורה" כשיש פסקה שנמחקה במעקב והתצוגה מסתירה אותה: אין בה שורות, והמעבר מדלג עליה (ui/view/lines.js)
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { newId } = await import('ky/src/util.js')
const { runCommand } = await import('ky/src/commands.js')
const { countLines, linePos } = await import('ky/src/ui/view/lines.js')
const wait = ms => new Promise(r => setTimeout(r, ms))
const by = { author: 'א', date: '2026-01-01T00:00:00Z' }
const p = (text, gone) =>
  S.nodes.paragraph.create(
    { id: newId(), tc: gone ? { del: by } : null },
    S.text(text, gone ? [S.marks.del.create(by)] : [])
  )
const doc = S.nodes.doc.create(null, [p('ראשונה'), p('נמחקה', true), p('שנייה'), p('שלישית')])
F.addTab(F.makeTab(doc, newDocMeta('שורות')))
await wait(500)
const at = n => {
  try {
    return app.view.state.doc.resolve(linePos(n)).parent.textContent
  } catch (e) {
    return e.message
  }
}
const read = () => ({ lines: countLines(0, app.view.state.doc.content.size), at: [1, 2, 3, 4, 9].map(at) })
const out = {}
for (const view of ['all', 'final']) {
  runCommand('track_view_' + view)
  await wait(300)
  out[view] = read()
}
return out
