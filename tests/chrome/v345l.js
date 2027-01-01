// עלונים: פעילים בלי שנבחר דבר. המתג בהגדרות מסתיר ומציג את פקודות היצירה; הלשונית לא מופיעה בחיבור רגיל בשום מצב
const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const Mo = await import('ky/src/app/modules.js')
const { commands } = await import('ky/src/commands/registry.js')
const o = {}
const snap = () => ({
  tab: [...document.querySelectorAll('.rtab')].some(t => t.textContent.trim() === 'עלון (ניסיוני)'),
  cmdNew: !!commands.get?.('new_leaflet') && !Mo.commandHidden(commands.get('new_leaflet'))
})
delete app.prefs.modules?.leaflet
o.byDefault = [Mo.moduleOn('leaflet'), snap()]
Mo.setModule('leaflet', false)
await w(500)
o.off = snap()
Mo.setModule('leaflet', true)
await w(800)
o.on = snap()
Mo.setModule('leaflet', false)
o.errors = app.errors.length
return o
