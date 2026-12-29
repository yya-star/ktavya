// מראה אופיס: פס לשוניות בהיר ורצועה לבנה רק בערכה הבהירה, אייקונים צבעוניים שצורתם לא משתנה, וקריאות הטקסט על הפס
const { app } = await import('ky/src/ctx.js')
const { FLUENT } = await import('ky/src/ui/fluentset.js')
const { ICON_COLORS } = await import('ky/src/ui/iconcolors.js')
const { fluentIcon } = await import('ky/src/ui/icons.js')
const wait = (ms = 200) => new Promise(r => setTimeout(r, ms))
const css = (s, p) => getComputedStyle(document.querySelector(s))[p]
const o = {}
const look = async change => {
  Object.assign(app.prefs, change)
  app.applyTheme()
  app.emit('ribbon')
  await wait()
  return {
    tabs: css('.ribbon-tabs', 'backgroundColor'),
    tabText: css('.ribbon-tabs [data-tab=insert]', 'color'),
    ribbon: css('.ribbon', 'backgroundColor'),
    paste: css('.ribbon [data-cmd=paste] path:last-of-type', 'fill')
  }
}
app.prefs.familiarUi = true
await app.file.newDoc('plain')
o.light = await look({ familiarUi: true, visualOffice: true, theme: 'light', ribbonTab: 'home' })
const dark = await look({ theme: 'dark' })
o.darkIsNotBlue = dark.tabs !== o.light.tabs && dark.ribbon !== o.light.ribbon
const off = await look({ theme: 'light', visualOffice: false })
o.offIsNotBlue = off.tabs !== o.light.tabs && off.paste !== o.light.paste
await look({ visualOffice: true })

// כל אייקון צבעוני קיים, וכל חלקי הציור שלו נשארו
o.badIcons = Object.entries(ICON_COLORS).flatMap(([name, { tint = {}, fill = {} }]) => {
  if (!FLUENT[name]) return [name + ' חסר']
  const parts = FLUENT[name][1].flatMap(d => d.split(/(?=M)/))
  const drawn = fluentIcon(name)
  const lost = parts.some(d => !drawn.includes(d)) || [...Object.keys(tint), ...Object.keys(fill)].some(i => !parts[i])
  return lost ? [name] : []
})
return o
