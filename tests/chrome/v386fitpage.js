const { app } = await import('ky/src/ctx.js')
await app.file.newDoc('plain')
app.ui.setView('write')
app.ui.writeLayout('pages')
const pane = document.querySelector('.editor-pane'),
  paper = pane.querySelector('.paper')
const wait = () => new Promise(r => setTimeout(r, 450))
const resize = async width => {
  document.body.style.width = width + 'px'
  await wait()
}
app.ui.zoom(0)
await resize(820)
const fit = () => pane.scrollWidth <= pane.clientWidth + 1 && Number(paper.style.zoom) < 1 && app.prefs.zoom === 1
const small = fit()
await resize(1320)
const large = Number(paper.style.zoom) === 1
await resize(820)
app.ui.zoom(3)
await wait()
const requested = app.prefs.zoom
await resize(790)
const manual = requested > 1 && Number(paper.style.zoom) === requested && app.prefs.fitWriting
app.ui.zoom(0)
await wait()
return { small, large, manual, reset: fit() }
