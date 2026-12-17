// ביקורת הקוד, סעיף 17 (ui/shell/narrow.js): שורת הלשוניות בחלון צר – בלי גלילה ("עוד ▾", ביאורים כסימן),
// ובפתיחה בחלון צר: בלי חלונית הצד (פחות מ־1400) או "כתיבה" לבד (פחות מ־1000), בלי לשמור בהעדפות.
const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const { narrowStart } = await import('ky/src/ui/shell/narrow.js')
const o = {}
const tabs = document.querySelector('.ribbon-tabs') || document.querySelector('.rtab').parentElement
const box = tabs.parentElement,
  keep = box.style.width
box.style.width = '420px'
window.dispatchEvent(new Event('resize'))
await w(400)
o.noScroll = tabs.scrollWidth <= tabs.clientWidth + 1
o.icons = !!app.noteStripTop?.classList.contains('nstrip-icons')
o.more = !!tabs.querySelector('.rtab-more')
o.activeVisible = !tabs.querySelector('.rtab.active').hidden
// "עוד ▾" פותח תפריט עם הלשוניות שהוסתרו, ובחירה מחליפה לשונית
tabs.querySelector('.rtab-more')?.click()
await w(150)
const items = [...document.querySelectorAll('.menu .mi')]
o.menuItems = items.length > 0
const pick = items.at(-1)?.textContent
items.at(-1)?.click()
await w(400)
o.switched = !!pick && document.querySelector('.rtab.active')?.textContent === pick
box.style.width = keep
window.dispatchEvent(new Event('resize'))
await w(400)
o.wideAgain = !tabs.querySelector('.rtab-more') && !app.noteStripTop?.classList.contains('nstrip-icons')
// פתיחה בחלון צר
const at = (W, view, outline) => {
  Object.defineProperty(window, 'innerWidth', { value: W, configurable: true })
  app.prefs.view = view
  app.prefs.outline = outline
  narrowStart()
  return app.prefs.view + '/' + app.prefs.outline
}
const saved = app.prefs.view,
  savedO = app.prefs.outline
o.w900 = at(900, 'split', true)
o.w1200 = at(1200, 'split', true)
o.w1600 = at(1600, 'split', true)
o.w900write = at(900, 'write', true)
delete window.innerWidth
app.prefs.view = saved
app.prefs.outline = savedO
o.errors = app.errors.length
return o
