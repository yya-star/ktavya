// ברירות מחדל (0.3.72): הסרגל מוסתר; הדפסה דרך PDF; בחלונית הצד בלי "הערות" ו"משוב" (חוץ מפתיחה מפקודה);
// חיבור חדש בפריסת הדפסה – חלונית העימוד וההדפסה ב"עימוד בסיסי"
const { app } = await import('ky/src/ctx.js')
const { PREF_DEFAULTS } = await import('ky/src/io/storage.js')
const { userPrefs } = await import('ky/src/ctx/prefs.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const PL = await import('ky/src/ui/pages/printlayout.js')
const { rulerOn } = await import('ky/src/ui/pages/ruler.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const P = userPrefs.prefs
const o = {
  defaults: { ruler: PREF_DEFAULTS.ruler, printVia: PREF_DEFAULTS.printVia, paneExtras: PREF_DEFAULTS.paneExtras }
}
const saved = { ruler: P.ruler, paneExtras: P.paneExtras, outlineTab: P.outlineTab, newDocLayout: P.newDocLayout }
delete P.ruler
o.rulerWithoutPref = rulerOn()
P.ruler = true
o.rulerOn = rulerOn()
// חלונית הצד
P.paneExtras = false
P.outlineTab = 'struct'
app.ui.sidePane('struct')
await w(300)
const tabs = () => [...document.querySelectorAll('.ol-tab')].map(b => b.textContent.replace(/ \(\d+\)$/, ''))
const menuText = () => tabs().join('|')
o.tabsDefault = menuText()
P.paneExtras = true
app.events?.emit?.('ribbon')
app.ui.sidePane('struct')
await w(300)
o.tabsWithExtras = menuText()
// חיבור חדש
P.newDocLayout = 'print'
const m = PL.applyNewDocLayout(newDocMeta('x'))
o.newDoc = { printLayout: m.settings.printLayout, paginate: m.settings.plPaginate, noteCols: m.settings.noteCols }
for (const [k, v] of Object.entries(saved))
  if (v === undefined) delete P[k]
  else P[k] = v
return o
