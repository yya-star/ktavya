// הזזת המחיצה שבין הכתיבה לעימוד: דף הכתיבה ממלא את רוחב החלון שלו, גם כשהוא גדל וגם אחרי זום ידני קודם
const { app } = await import('ky/src/ctx.js')
const { docState } = await import('ky/src/ctx/doc.js')
const { events } = await import('ky/src/ctx/events.js')
const { services } = await import('ky/src/ctx/services.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const $ = s => document.querySelector(s)
const o = {}
await app.file.newDoc('plain')
app.prefs.writeLayout = 'pages'
services.ui.setView('split')
await w(900)

const pane = $('.editor-pane'),
  paper = $('.paper'),
  bar = $('.pane-resizer')
// גרירה אמיתית של המחיצה, עד שחלון הכתיבה תופס את החלק הזה
bar.setPointerCapture = () => {}
bar.hasPointerCapture = () => true
const drag = async part => {
  const r = pane.getBoundingClientRect(),
    x = r.right - part * (pane.clientWidth + $('.pages-pane').clientWidth),
    fire = (type, at) =>
      bar.dispatchEvent(
        new PointerEvent(type, { clientX: at, clientY: 300, pointerId: 1, isPrimary: true, button: 0, bubbles: true })
      )
  fire('pointerdown', bar.getBoundingClientRect().left)
  fire('pointermove', x)
  fire('pointerup', x)
  await w(500)
}
const zoom = () => Number(paper.style.zoom)
// כמה מהרוחב הדף תופס; 32 פיקסלים נשארים סביבו
const fills = () => {
  const spare = pane.clientWidth - paper.getBoundingClientRect().width
  return spare >= 28 && spare <= 46
}
const wheel = async () => {
  pane.dispatchEvent(new WheelEvent('wheel', { deltaY: 60, ctrlKey: true, bubbles: true, cancelable: true }))
  await w(300)
}

await drag(0.45)
const narrow = zoom()
o.narrow = fills()
await drag(0.75)
o.wide = fills()
o.grew = zoom() > narrow
// זום ידני עוצר את המעקב, והזזה נוספת מחזירה אותו
await wheel()
const manual = zoom()
o.manual = !fills()
window.dispatchEvent(new Event('resize'))
await w(200)
o.manualStays = zoom() === manual
await drag(0.6)
o.again = fills()
// מהמקלדת
bar.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true }))
await w(800)
o.keys = fills()
// שינוי של חלונית הצד מזיז גם הוא את רוחב הכתיבה
$('.main').style.setProperty('--side-w', '320px')
await w(400)
o.side = fills()
// טורים: מתאים בהזזה, ולא זז כשהחלון משתנה
docState.meta.layout.body.columns = 2
events.emit('meta')
await w(900)
await drag(0.7)
const columns = zoom()
o.columns = fills()
$('.main').style.setProperty('--side-w', '200px')
await w(400)
o.columnsStay = zoom() === columns
// הזום של תצוגת הכתיבה לבדה לא השתנה
services.ui.setView('write')
await w(500)
o.alone = zoom() <= app.prefs.zoom
return o
