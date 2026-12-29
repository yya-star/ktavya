// סרגלי הצד: כל חלונית נפתחת ונסגרת בלחיצה, מספר להערות, חיבור Word, ומתג כבוי. ושורת החלון של המפעיל מול חיבור מדומה
const { app } = await import('ky/src/ctx.js')
const { docState } = await import('ky/src/ctx/doc.js')
const F = await import('ky/src/ui/shell/windowframe.js')
const wait = (ms = 250) => new Promise(r => setTimeout(r, ms))
const q = s => document.querySelector(s)
const all = s => [...document.querySelectorAll(s)]
const o = {}
const set = async change => {
  Object.assign(app.prefs, change)
  app.applyTheme()
  app.emit('ribbon')
  app.ui.applyLayout()
  await wait()
}
const ic = id => q('.side-bar [data-pane=' + id + ']')
const pressed = () => all('.side-ic[aria-pressed=true]').map(b => b.dataset.pane)
const shown = s => !!q(s)?.getClientRects().length
const openPane = () => q('.outline').offsetWidth > 0
const press = async id => {
  ic(id).click()
  await wait()
}

await set({ familiarUi: true, sideBars: true, outline: false, view: 'write', leftTab: 'pages' })
await app.file.newDoc('plain')
await wait(500)
o.buttons = all('.side-ic').map(b => b.dataset.pane + ' ' + b.getAttribute('aria-label'))
o.width = q('.side-bar').offsetWidth
o.old = [shown('.side-handle'), shown('.pages-handle'), shown('.side-toggle')]
o.start = pressed()
o.panes = {}
for (const id of ['struct', 'notes', 'styles', 'properties', 'comments']) {
  await press(id)
  o.panes[id] = [pressed(), q('.outline .ol-name').textContent, openPane(), all('.outline .ol-tab').length]
}
await press('comments')
o.closed = [pressed(), openPane()]
await press('pages')
await press('struct')
o.both = [pressed(), shown('.pages-pane'), openPane()]
await press('pages')
q('.outline .ol-close').click()
await wait()
o.none = [pressed(), shown('.pages-pane'), openPane()]

// הערת מגיה פתוחה נספרת על הכפתור
docState.meta.settings.comments = [{ id: 'c1', text: 'לבדוק', time: Date.now() }]
app.emit('meta')
await wait()
o.count = ic('comments').querySelector('.side-count')?.textContent
docState.meta.settings.comments = []
app.emit('meta')
await wait()
o.noCount = !ic('comments').querySelector('.side-count')

// הדף לא נדחק: רוחב הכתיבה קטן רק ברוחב שני הסרגלים
o.room = q('.main').clientWidth - q('.editor-pane').offsetWidth

await set({ sideBars: false })
o.off = [shown('.side-bar'), shown('.side-handle'), shown('.pages-handle')]
await set({ sideBars: true, familiarUi: false })
o.offFamiliar = [shown('.side-bar'), shown('.side-handle')]
await set({ familiarUi: true })

// שורת החלון
const log = []
let maximised = false
F.installWindowFrame({
  own: false,
  post: m => log.push(m),
  act: async () => ({ maximised })
})
o.nativeFrame = [all('.win-buttons').length, document.body.classList.contains('own-frame')]
F.installWindowFrame({
  own: true,
  post: m => log.push(m),
  act: async a => {
    log.push(a)
    if (a === 'max') maximised = !maximised
    return { maximised }
  }
})
await wait()
const at = q('.win-close').getBoundingClientRect(),
  tab = q('.titlebar .doctab').getBoundingClientRect()
o.sameRow = tab.top < at.bottom && at.left < 5 && tab.left > innerWidth / 2
o.order = all('.win-buttons button')
  .sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left)
  .map(b => b.title)
log.length = 0
q('.win-max').click()
await wait()
o.max = [q('.win-max').title, document.body.classList.contains('win-maximised'), shown('.win-edge-n')]
q('.win-max').click()
await wait()
q('.win-edge-se').dispatchEvent(new PointerEvent('pointerdown', { button: 0 }))
const mouse = (type, target, x, y, buttons = 1) =>
  target.dispatchEvent(new MouseEvent(type, { bubbles: true, button: 0, buttons, clientX: x, clientY: y }))
mouse('mousedown', q('.titlebar'), 400, 10)
mouse('mousemove', q('.titlebar'), 420, 14)
mouse('mouseup', q('.titlebar'), 420, 14, 0)
mouse('dblclick', q('.titlebar'), 420, 14)
mouse('mousedown', q('.doctab'), 900, 10)
mouse('mousemove', q('.doctab'), 930, 14)
mouse('mouseup', q('.doctab'), 930, 14, 0)
q('.win-min').click()
q('.win-close').click()
await wait()
o.log = log
return o
