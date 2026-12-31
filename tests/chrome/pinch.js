const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
app.ui.setView('split')
await w(1500)
const z0 = app.prefs.zoom,
  p0 = app.pv.state.zoom
const ev = new WheelEvent('wheel', { deltaY: -100, ctrlKey: true, bubbles: true, cancelable: true })
document.querySelector('.paper').dispatchEvent(ev)
await w(100)
const ev2 = new WheelEvent('wheel', { deltaY: 100, ctrlKey: true, bubbles: true, cancelable: true })
document.querySelector('.pages-pane').dispatchEvent(ev2)
await w(100)
return { prevented: ev.defaultPrevented, z0, z1: app.prefs.zoom, p0, p1: app.pv.state.zoom }
