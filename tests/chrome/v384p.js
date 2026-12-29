// חלונית העימוד: צרה יותר בפתיחה, נצמדת לעמודים בזום ידני, והכתיבה מקבלת את המקום. "הוסף תבנית…" בסוף הבורר
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')
const wait = (ms = 400) => new Promise(r => setTimeout(r, ms))
const $ = s => document.querySelector(s)
const width = e => e.getBoundingClientRect().width
document.body.style.width = '1500px'
app.ui.setView('write')
await F.newDoc('mb')
app.view.dispatch(app.view.state.tr.insertText('טקסט לבדיקת החלונית'))
app.ui.setView('split')
app.instance.ws.outline.show('styles')
await wait(1500)
const pane = $('.pages-pane'),
  write = $('.editor-pane'),
  head = $('.pages-head')
const page = () => width($('.pages-wrap > .sheet-shell'))
const state = () => ({
  tight: pane.clientWidth - page() <= 20,
  whole: head.scrollWidth <= head.clientWidth + 1,
  scroll: pane.scrollWidth > pane.clientWidth
})
const out = { side: width($('.outline')), fit: state() }
out.smaller = width(pane) < width(write) * 0.7
const total = width(pane) + width(write)
app.pv.setZoom(0.36)
await wait()
out.manual = state()
out.given = Math.abs(width(pane) + width(write) - total) < 2
app.pv.setZoom(0.12)
await wait()
out.tiny = { zoom: app.pv.state.zoom, whole: state().whole, pane: width(pane) < 260 }
app.pv.setZoom(0.36)
await wait()
app.pv.fitWidth()
await wait()
out.back = { ...state(), same: Math.abs(width(pane) + width(write) - total) < 2 }
const css = e => getComputedStyle(e)
// הגבול של כל סרגל הוא בצד של החלוניות
out.bars = [...document.querySelectorAll('.side-bar')].map(e => ({
  tone: css(e).backgroundColor !== css(pane).backgroundColor,
  right: css(e).borderRightWidth,
  left: css(e).borderLeftWidth
}))
const select = $('.tpl-sel'),
  before = select.value,
  last = select.options[select.options.length - 1]
out.last = last.textContent
select.value = last.value
select.dispatchEvent(new Event('change'))
await wait()
out.wizard = !!$('.lw-q')
out.kept = select.value === before
$('.dlg-back .dlg-x, .dlg .x, .dlg [aria-label="סגירה"]')?.click()
document.body.style.width = ''
out.errors = app.errors.length
return out
