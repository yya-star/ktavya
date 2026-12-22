// F2: כוכב (או Ctrl+D) מוסיף פקודה לסרגל הגישה המהירה ומסיר אותה; בלי חיפוש המועדפים ראשונים
const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const { openPalette } = await import('ky/src/ui/shell/palette.js')
app.prefs.qa = null
openPalette()
await w(200)
const inp = document.querySelector('.palette input')
const o = {}
inp.value = 'ספירת מילים'
inp.dispatchEvent(new Event('input'))
await w(100)
const id = () =>
  document.querySelector('.pl-item.hl') &&
  [...document.querySelectorAll('.pl-item.hl span')][1]?.firstChild?.textContent
o.first = id()
inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'd', ctrlKey: true, bubbles: true }))
await w(100)
const added = app.prefs.qa.at(-1)
o.added = !!added && added !== '|'
o.inBar =
  !!document.querySelector(`.qa-cmds [data-cmd="${added}"]`) ||
  document.querySelectorAll('.qa-cmds button').length === 7
o.starOn = !!document.querySelector('.pl-item.hl .star.on')
inp.value = ''
inp.dispatchEvent(new Event('input'))
await w(100)
o.favFirst =
  document.querySelectorAll('.pl-item .star.on').length >= 6 &&
  !!document.querySelector('.pl-item:first-child .star.on')
// שוב Ctrl+D על אותה פקודה – יוצאת מהסרגל
inp.value = 'ספירת מילים'
inp.dispatchEvent(new Event('input'))
await w(100)
inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'd', ctrlKey: true, bubbles: true }))
await w(100)
o.removed = !app.prefs.qa.includes(added)
inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
app.prefs.qa = null
app.emit('qa')
return o
