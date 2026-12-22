// Contrast and the visual opt-out using the real computed styles.
const { app } = await import('ky/src/ctx.js')
const { openPalette } = await import('ky/src/ui/shell/palette.js')
const { VISUAL_FLAGS } = await import('ky/src/ui/shell/visual-flags.js')
const prev = { ...app.prefs }
const luminance = color =>
  color
    .match(/[\d.]+/g)
    .slice(0, 3)
    .reduce((sum, channel, i) => {
      const v = Number(channel) / 255
      return sum + [0.2126, 0.7152, 0.0722][i] * (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
    }, 0)
const ratio = (a, b) => {
  const pair = [luminance(a), luminance(b)].sort((x, y) => x - y)
  return (pair[1] + 0.05) / (pair[0] + 0.05)
}
const read = node => getComputedStyle(node)
const out = {}
try {
  app.prefs.look = 'office'
  app.prefs.lookLab = false
  app.prefs.theme = 'dark'
  app.prefs.visualSurfaces = false
  app.applyTheme()
  const paper = read(document.body).getPropertyValue('--paper').trim()
  const doc = app.view.state.doc
  openPalette()
  const palette = document.querySelector('.palette')
  const oldColor = read(palette).backgroundColor
  app.prefs.visualSurfaces = true
  app.applyTheme()
  const style = read(palette)
  out.paletteDark = ratio(style.color, style.backgroundColor) >= 4.5
  out.changed = style.backgroundColor !== oldColor
  out.noPaperChange = read(document.body).getPropertyValue('--paper').trim() === paper
  app.prefs.visualSurfaces = false
  app.applyTheme()
  out.reversible = read(palette).backgroundColor === oldColor
  app.prefs.visualSurfaces = true
  app.applyTheme()
  palette.querySelector('input').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
  for (const theme of ['light', 'sepia', 'dark']) {
    app.prefs.theme = theme
    app.applyTheme()
    const dlg = app.ui.settings('common')
    const btn = dlg.box.querySelector('.dlg-foot .pri')
    out[theme] = ratio(read(btn).color, read(btn).backgroundColor) >= 4.5
    dlg.box.querySelector('.dlg-x').click()
  }
  out.docUnchanged = app.view.state.doc.eq(doc)
  out.allClasses = VISUAL_FLAGS.every(
    ([key, cls]) => document.body.classList.contains(cls) === (app.prefs[key] !== false)
  )
} finally {
  Object.assign(app.prefs, prev)
  app.applyTheme()
}
return out
