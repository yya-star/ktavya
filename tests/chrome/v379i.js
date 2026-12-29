// חיפוש והחלפה בחלונית הימנית: פתיחה מהסרגל ומהמקלדת, חזרה למה שהיה פתוח, ניקוי הסימון, החלפה, ובלי סרגלי צד – חלון צף
const { app } = await import('ky/src/ctx.js')
const { findKey } = await import('ky/src/ui/shell/find.js')
const { runCommand } = await import('ky/src/commands.js')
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
const pane = () => (q('.outline').offsetWidth ? q('.side-ic[aria-pressed=true]')?.dataset.pane : null)
const marks = () => findKey.getState(app.view.state).hits.length
const box = () => q('.findbar')
const shown = () => box().getClientRects().length > 0
const press = async id => {
  q('.side-bar [data-pane=' + id + ']').click()
  await wait()
}
const type = async text => {
  q('#ky-find-q').value = text
  q('#ky-find-q').dispatchEvent(new Event('input'))
  await wait(400)
}
const key = async (node, k) => {
  node.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }))
  await wait()
}
const state = () => [pane(), shown(), box().classList.contains('docked'), marks()]

await set({
  familiarUi: true,
  visualOffice: true,
  sideBars: true,
  outline: false,
  view: 'write',
  newDocLayout: 'print'
})
await app.file.newDoc('plain')
await wait(500)
app.view.dispatch(app.view.state.tr.insertText('שלום עולם. שלום לכם, ושלום על ישראל.', 1))

await press('find')
o.icon = state()
o.focus = document.activeElement === q('#ky-find-q')
await type('שלום')
o.found = [marks(), q('.fcount').textContent, all('.fres button').length]
o.resultsInView = q('.fres button').getBoundingClientRect().bottom < innerHeight
o.options = [q('.fgroups').getClientRects().length > 0]
q('.fmoreopts').click()
o.options.push(q('.fgroups').getClientRects().length > 0)
q('.fmoreopts').click()
o.fits = all('.findbar :is(button, input, select)')
  .filter(b => b.getClientRects().length)
  .every(b => {
    const r = b.getBoundingClientRect(),
      p = q('.outline').getBoundingClientRect()
    return r.left >= p.left - 1 && r.right <= p.right + 1
  })

// הקלדה בחיבור מעדכנת את התוצאות ולא מוחקת את השדות
app.view.dispatch(app.view.state.tr.insertText('שלום ', 1))
await wait(700)
o.live = [marks(), q('#ky-find-q').value]

// החלפה אחת, ואחר כך הכול
q('#ky-find-r').value = 'ברכה'
const button = name => all('.findbar .btn').find(b => b.textContent === name)
button('החלף').click()
await wait()
o.one = [marks(), app.view.state.doc.textContent]
button('החלף הכול').click()
await wait()
o.all = [marks(), app.view.state.doc.textContent]

// לחיצה חוזרת סוגרת; פתיחה חוזרת זוכרת את השאלה
await type('ברכה')
await press('find')
o.closed = state()
await press('find')
o.again = [...state(), q('#ky-find-q').value]
q('.outline .ol-close').click()
await wait()
o.byX = state()

// מהמקלדת כשפתוחה חלונית אחרת: Esc מחזיר אליה
await press('struct')
runCommand('find')
await wait()
o.key = [...state(), q('.findbar .ftoggle').getAttribute('aria-expanded')]
runCommand('replace')
await wait()
o.replace = q('.findbar .ftoggle').getAttribute('aria-expanded')
await key(q('#ky-find-q'), 'Escape')
o.esc = [...state(), app.view.hasFocus()]
await press('find')
await press('styles')
o.other = state()
o.saved = app.prefs.outlineTab

// כתיבה ממוקדת (בלי חלוניות) ובלי סרגלי צד – חלון צף
document.body.classList.add('focus')
runCommand('find')
await wait()
o.focusMode = [shown(), box().classList.contains('docked')]
app.ui.focusMode()
await press('find')
o.back = state()
await set({ sideBars: false })
o.off = [shown(), marks(), q('.outline .ol-tab.active')?.textContent]
runCommand('find')
await wait()
o.floating = [shown(), box().classList.contains('docked'), q('.fgroups').getClientRects().length > 0]
await key(q('#ky-find-q'), 'Escape')
o.floatingClosed = [shown(), marks()]
return o
