// המתג שבשורת המצב: כתיבה, על הדף, זה לצד זה. בלחיצה ובמקשים; "עמודים" תחת "עוד"; ומעבר בין חיבור, מסמך Word ועלון
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')
const { events } = await import('ky/src/ctx/events.js')
const { addTab, makeTab, switchTab } = await import('ky/src/io/fileops.js')
const { newLeaflet } = await import('ky/src/leaflet/model.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const wait = ms => new Promise(r => setTimeout(r, ms))
const button = id => document.querySelector(`.status .view-seg [data-view="${id}"]`)
const more = () => document.querySelector('.status .seg-more')
const seen = s => !!document.querySelector(s)?.getClientRects().length
const now = () => ({
  on: [...document.querySelectorAll('.status [data-view].on')].map(b => b.textContent).join(),
  pressed: [...document.querySelectorAll('.status [data-view][aria-pressed=true]')].map(b => b.dataset.view).join(),
  onpage: document.body.classList.contains('onpage'),
  pages: seen('.pages-wrap'),
  writing: seen('.editor-pane:not(.hidden) .paper') && !document.body.classList.contains('onpage'),
  more: more().textContent.trim()
})
// העמוד נכנס כולו ברוחב של החלונית, גם אחרי כתיבה על הדף בהגדלה
const fits = () => {
  const pane = document.querySelector('.pages-wrap').parentElement
  return pane.scrollWidth <= pane.clientWidth + 1
}
const click = async id => {
  button(id).click()
  await wait(700)
  return now()
}
const key = async (code, shiftKey = false) => {
  app.view.dom.dispatchEvent(
    new KeyboardEvent('keydown', { key: code, code, shiftKey, bubbles: true, cancelable: true })
  )
  await wait(600)
  return now()
}
const toasts = () => [...document.querySelectorAll('.toast')].map(t => t.textContent).join(' ')

await wait(500)
const book = app.tab
const o = {
  buttons: [...document.querySelectorAll('.status [data-view]')].filter(b => !b.hidden).map(b => b.textContent)
}
o.click = {
  onpage: await click('onpage'),
  split: await click('split'),
  back: await click('onpage'),
  write: await click('write')
}
o.keys = { F6: await key('F6'), onpage: await key('F7', true), F7: await key('F7'), F5: await key('F5') }

await click('onpage')
o.zoom = { onpage: app.prefs.pageFit, fits: fits() }
await click('split')
o.zoom.split = fits()
await click('write')

// "עמודים" תחת "עוד": גם מ"על הדף", שהיא אותה תצוגה
await click('onpage')
more().click()
await wait(150)
o.menu = [...document.querySelectorAll('.menu .mi')].map(x => x.textContent.trim()).filter(x => /F\d$/.test(x))
;[...document.querySelectorAll('.menu .mi')].find(x => /עמודיםF7$/.test(x.textContent)).click()
await wait(600)
o.pages = now()

// אחרי מעבר למסמכים שאין בהם "על הדף", המצב של החיבור נשאר
await click('onpage')
const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0))
await F.openFile(new File([b64(window.FIXW['notes4.docx'])], 'notes4.docx'))
await wait(1200)
const word = app.tab
o.word = { hidden: button('onpage').hidden, shown: now() }
document.querySelectorAll('.toast').forEach(t => t.remove())
await click('split')
o.word.refused = /במסמך Word אין עימוד תורני/.test(toasts())
app.prefs.wordLayout = true
events.emit('word-layout')
const ready = events.once('word-layout-ready', 20000)
button('split').click()
await ready
o.word.split = { ...now(), pane: seen('.wl-pane') }
o.word.write = { ...(await click('write')), pane: seen('.wl-pane') }
app.prefs.wordLayout = false
events.emit('word-layout')

const { meta } = newLeaflet('blank', 'עלון')
addTab(makeTab(S.nodes.doc.createAndFill(), meta))
await wait(600)
o.leaflet = { hidden: button('onpage').hidden, onpage: now().onpage }
switchTab(word)
await wait(600)
o.wordAgain = { hidden: button('onpage').hidden, onpage: now().onpage }
switchTab(book)
await wait(900)
o.book = { hidden: button('onpage').hidden, ...(await click('onpage')) }

// כשהעמודים הם דפי הכתיבה עצמם, "על הדף" מביא אליהם ומסביר
Object.assign(app.meta.settings, { printLayout: true, plPaginate: 'print' })
events.emit('meta')
await click('write')
document.querySelectorAll('.toast').forEach(t => t.remove())
o.print = { ...(await click('onpage')), layout: app.prefs.writeLayout, told: /פריסת ההדפסה/.test(toasts()) }
return o
