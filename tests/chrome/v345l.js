// עלונים: הפעלת המודול בהגדרות מציגה את לשונית העלון, את סוגי העלון במסמך חדש ואת הפקודות
const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const Mo = await import('ky/src/app/modules.js')
const { commands } = await import('ky/src/commands/registry.js')
const o = {}
const snap = () => ({
  tab: [...document.querySelectorAll('.rtab')].some(t => t.textContent.trim() === 'עלון'),
  cmdNew: !!commands.get?.('new_leaflet') && !Mo.commandHidden(commands.get('new_leaflet'))
})
Mo.setModule('leaflet', false)
await w(500)
o.off = snap()
Mo.setModule('leaflet', true)
await w(800)
o.on = snap()
Mo.setModule('leaflet', false)
o.errors = app.errors.length
return o
