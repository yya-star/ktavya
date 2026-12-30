// "שוליים ▾" ברצועה: שוליים מוכנים, וחלון שוליים מותאמים עם תצוגה מקדימה (במראה – שני עמודים)
const { app } = await import('ky/src/ctx.js')
const M = await import('ky/src/ui/dialogs/margins.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const P = app.meta.layout.page
const pick = () => ({ top: P.top, bottom: P.bottom, inner: P.inner, outer: P.outer, mirror: !!P.mirror })
const r = { menu: M.MARGIN_MENU.map(m => m[0]) }
M.applyMarginPreset('צרים')
r.narrow = { page: pick(), name: M.marginPresetOf(P) }
M.applyMarginPreset('מראה (ספר דו־צדדי)')
r.mirror = { page: pick(), name: M.marginPresetOf(P) }
// "שוליים מותאמים…" – הלשונית "שוליים" של הגדרת העמוד: עליון 30, בלי מראה
const { runCommand } = await import('ky/src/commands.js')
runCommand('standard_page')
await w(400)
const dlg = [...document.querySelectorAll('.dlg')].pop()
r.pagesShown = dlg.querySelectorAll('.mg-preview svg rect').length / 2
const inputs = dlg.querySelectorAll('.mg-dlg input[type=number]')
inputs[0].value = '30'
inputs[0].dispatchEvent(new Event('change'))
const box = dlg.querySelector('.mg-dlg input[type=checkbox]')
box.checked = false
box.dispatchEvent(new Event('change', { bubbles: true }))
await w(50)
r.pagesAfter = dlg.querySelectorAll('.mg-preview svg rect').length / 2
;[...dlg.querySelectorAll('.dlg-foot .btn')].find(b => b.textContent === 'אישור').click()
await w(100)
r.custom = { page: pick(), name: M.marginPresetOf(P) }
// הבקר ברצועה, בלשונית "פריסה"
;[...document.querySelectorAll('[role=tab], .rb-tab, .rtab')].find(t => t.textContent.trim() === 'פריסה')?.click()
await w(200)
const sel = document.querySelector('select[aria-label="שוליים"]')
r.ribbon = sel ? [...sel.options].map(o => o.textContent).slice(-2) : null
return r
