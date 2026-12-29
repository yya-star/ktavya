// Verify the visual-only preference against actual ribbon, grouped commands and document.
const { app } = await import('ky/src/ctx.js')
const original = { ...app.prefs }
const wait = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
const q = selector => document.querySelector(selector)
const read = selector => getComputedStyle(q(selector))
const ids = () => [...document.querySelectorAll('.ribbon [data-cmd]')].map(b => b.dataset.cmd)
const out = {}
try {
  app.prefs.look = 'office'
  app.prefs.lookLab = false
  app.prefs.ribbonCollapsed = false
  app.prefs.ribbonTab = 'home'
  app.prefs.uxNavigation = true
  const doc = app.view.state.doc
  for (const arrangement of ['previous', 'studio']) {
    app.prefs.ribbonArrangement = arrangement
    app.prefs.visualSurfaces = true
    app.prefs.theme = 'light'
    app.prefs.visualRibbon = false
    app.applyTheme()
    app.emit('ribbon')
    await wait()
    const height = q('.ribbon').getBoundingClientRect().height
    const group = read('.ribbon .rgroup').boxShadow
    const commands = ids()
    const tabs = [...document.querySelectorAll('.ribbon-tabs [data-tab]')].map(tab => tab.dataset.tab)
    app.prefs.visualRibbon = true
    app.applyTheme()
    app.emit('ribbon')
    await wait()
    out[arrangement] =
      !!read('.ribbon').getPropertyValue('--vr-accent').trim() &&
      read('.ribbon .rgroup').boxShadow !== group &&
      q('.ribbon').getBoundingClientRect().height === height &&
      JSON.stringify(ids()) === JSON.stringify(commands) &&
      JSON.stringify([...document.querySelectorAll('.ribbon-tabs [data-tab]')].map(tab => tab.dataset.tab)) ===
        JSON.stringify(tabs)
    app.prefs.visualRibbon = false
    app.applyTheme()
    out[arrangement + 'Rollback'] =
      !read('.ribbon').getPropertyValue('--vr-accent').trim() && read('.ribbon .rgroup').boxShadow === group
  }
  app.prefs.visualRibbon = true
  for (const theme of ['dark', 'sepia', 'light']) {
    app.prefs.theme = theme
    app.applyTheme()
    const active = read('.ribbon-tabs .rtab.active')
    out[theme] = active.boxShadow !== 'none' && !!active.getPropertyValue('--vr-accent').trim()
  }
  app.prefs.visualSurfaces = false
  app.applyTheme()
  out.independent =
    document.body.classList.contains('visual-ribbon') &&
    !document.body.classList.contains('visual-surfaces') &&
    !!read('.ribbon').getPropertyValue('--vr-accent').trim()
  out.documentUnchanged = app.view.state.doc.eq(doc)
} finally {
  Object.assign(app.prefs, original)
  app.applyTheme()
  app.emit('ribbon')
}
return out
