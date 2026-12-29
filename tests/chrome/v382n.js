const { app } = await import('ky/src/ctx.js')
const { newDoc } = await import('ky/src/io/fileops/open.js')
const { runCommand } = await import('ky/src/commands.js')
const wait = (ms = 400) => new Promise(r => setTimeout(r, ms))
// הסרגל נכנס בשורה גם אחרי שהכיתובים התעדכנו, בלי לשנות את גודל החלון
const fresh = {}
for (const width of [1100, 1024]) {
  document.body.style.width = width + 'px'
  window.dispatchEvent(new Event('resize'))
  await wait()
  await newDoc('mb')
  await wait(900)
  const row = document.querySelector('.ribbon-tabs')
  fresh[width] = row.scrollWidth <= row.clientWidth + 1
}
const paragraph = document.querySelector('.blank-doc .ProseMirror > p:first-of-type')
const hint = getComputedStyle(paragraph, '::before')
const contained = hint.content.includes('Ctrl+1') && parseFloat(hint.width) <= paragraph.clientWidth + 1
app.view.dispatch(app.view.state.tr.insertText('פתיחה'))
await wait()
const tabs = document.querySelector('.ribbon-tabs')
const inspect = async () => {
  const results = []
  for (const width of [1024, 1366, 1920]) {
    document.body.style.width = width + 'px'
    window.dispatchEvent(new Event('resize'))
    await wait()
    const bar = app.noteStripTop
    const all = [...bar.querySelectorAll('.series-buttons button')]
    const visible = all.filter(b => b.offsetWidth && parseFloat(getComputedStyle(b).fontSize) > 0)
    const first = all.slice(0, 3).every(b => visible.includes(b) && b.scrollWidth <= b.clientWidth + 1)
    const current = all.find(b => b.getAttribute('aria-pressed') === 'true')
    const more = bar.querySelector('.note-more')
    results.push({
      first: all.length >= 3 && first,
      active: app.activeInner ? visible.includes(current) : !current,
      available: visible.length === all.length || !!more?.offsetWidth,
      fit: tabs.scrollWidth <= tabs.clientWidth + 1
    })
  }
  return results
}
const out = { fresh, contained, dismissed: !document.querySelector('.blank-doc'), before: await inspect() }
runCommand('note:s1')
await wait()
out.open = !!app.activeInner
out.inside = await inspect()
runCommand('back_to_anchor')
await wait()
out.closed = !app.activeInner
document.body.style.width = '1024px'
window.dispatchEvent(new Event('resize'))
await wait()
const bar = app.noteStripTop
const extra = [...bar.querySelectorAll('.series-buttons button')].filter(b => !b.offsetWidth)
bar.querySelector('.note-more')?.click()
await wait(100)
const rows = [...document.querySelectorAll('.menu .mi[data-cmd]')]
out.menu =
  extra.length > 0 && rows.length === extra.length && rows.every((r, i) => r.dataset.cmd === extra[i].dataset.action)
rows[0]?.click()
await wait()
const active = bar.querySelector('[aria-pressed="true"]')
out.extra = !!active?.offsetWidth && active.dataset.sys === extra[0]?.dataset.sys
if (app.activeInner) {
  const v = app.activeInner.innerView
  v.dispatch(v.state.tr.insertText('בדיקה'))
  bar.querySelector('[data-action="note_nested"]').click()
  await wait()
  out.nested = app.meta.systems.some(s => s.nestedOnly)
  runCommand('back_to_anchor')
  await wait()
  if (app.activeInner) runCommand('back_to_anchor')
  await wait()
  out.back = !app.activeInner
}
out.errors = app.errors.length
return out
