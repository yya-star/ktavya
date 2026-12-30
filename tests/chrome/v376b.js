// סידור שורת המצב (visualStatus): בשורה רק מה שצריך בזמן הכתיבה; השאר בתפריט "עוד", ומשם אפשר להחזיר פריט לשורה
const { app } = await import('ky/src/ctx.js')
const { schema } = await import('ky/src/doc/schema.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const F = await import('ky/src/io/fileops.js')
const w = (ms = 150) => new Promise(r => setTimeout(r, ms))
const N = schema.nodes
F.addTab(
  F.makeTab(
    N.doc.create(null, [
      N.paragraph.create({ id: 'p' }, [
        schema.text('ועיקר הדברים כך הוא'),
        N.note.create({ id: 'n1', sys: 's1' }, schema.text('ביאור'))
      ])
    ]),
    newDocMeta('ד')
  )
)
app.ui.setView('write')
app.ui.writeLayout('pages')
await w(600)
const set = async change => {
  Object.assign(app.prefs, change)
  app.applyTheme()
  app.emit('ribbon')
  await w()
}
const visible = () =>
  [...document.querySelectorAll('.status-controls > *')]
    .filter(x => x.getClientRects().length && x.textContent.trim())
    .map(x => x.className.replace(/ (on|dim)\b/g, ''))
const rows = () => [...document.querySelectorAll('.menu:not(.msub) .mi')].map(x => x.textContent)
const open = async () => {
  document.querySelector('.status .seg-more').click()
  await w()
}
const pick = async text => {
  const name = x => x.textContent.replace(/^✓ | ◂$/g, '').trim()
  const row = [...document.querySelectorAll('.menu .mi')].find(x => name(x).replace(/F\d$/, '') === text)
  row.click()
  await w()
}
const o = {}
await set({ visualStatus: false, statusShow: [] })
o.old = visible()
await open()
o.oldMenu = rows()
await pick('ביאורים ברצף')
app.ui.setView('write')
await w(300)

await set({ visualStatus: true })
o.tidy = visible()
await open()
o.menu = rows()
await pick('כתיבה ברצף')
o.flow = app.prefs.writeLayout
await w(300)
await open()
await pick('איפה הביאורים נפתחים')
o.noteOpen = [...document.querySelectorAll('.msub .mi')].map(x => x.textContent)
await pick('מרחפת')
await open()
await pick('איפה הביאורים נפתחים')
o.chosen = [...document.querySelectorAll('.msub .mi')].map(x => x.textContent).filter(x => x.startsWith('✓'))
document.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))

// להחזיר פריט לשורה, ולהוריד אותו
await open()
await pick('מה מוצג בשורה')
await pick('סגנון הפסקה')
o.withStyle = visible()
o.savedChoice = app.prefs.statusShow
await open()
await pick('מה מוצג בשורה')
await pick('סגנון הפסקה')
o.without = visible().length === o.withStyle.length - 1

// בתצוגת "ביאורים ברצף" הכפתור אומר איפה נמצאים
app.ui.setView('notes')
await w(300)
o.moreName = document.querySelector('.status .seg-more').textContent.trim()
app.ui.setView('write')
const bar = document.querySelector('.status')
o.oneLine = bar.getBoundingClientRect().height <= 34 && bar.scrollWidth <= bar.clientWidth + 1
await set({ visualStatus: false })
o.offAgain = JSON.stringify(visible()) === JSON.stringify(o.old)
await set({ visualStatus: true })
return o
