// הערות מגיה בחלונית הצד, לשוניות בחלון הפסקה, פס התראה קבוע, קבוצת תצוגות בשורת המצב
const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const F = await import('ky/src/io/fileops.js')
const { example } = await import('ky/src/doc/examples.js')
const { runCommand } = await import('ky/src/commands.js')
const { schema } = await import('ky/src/doc/schema.js')
const { TextSelection } = await import('prosemirror-state')
const e = example('mb-left')
F.addTab(F.makeTab(e.doc, e.meta))
await w(400)
const out = {},
  v = app.view
let a = 0
v.state.doc.descendants((n, pos) => {
  if (!a && n.isText && n.text.length > 10) a = pos
  return !a
})
app.meta.settings.comments = [{ id: 'c1', author: 'משה', date: '2026-12-10T08:00:00Z', text: 'לבדוק', done: false }]
v.dispatch(v.state.tr.addMark(a, a + 4, schema.marks.comment.create({ id: 'c1' })))
await w(100)
// הערות בחלונית הצד
runCommand('comment_list')
await w(300)
out.paneOpen = app.prefs.outline === true && app.prefs.outlineTab === 'comments'
out.noDialog = !document.querySelector('.dlg')
out.tabLabel = [...document.querySelectorAll('.ol-tab')].find(t => t.classList.contains('active'))?.textContent
out.rows = document.querySelectorAll('.ol-body .cmt-row').length
document.querySelector('.ol-body .cmt-quote').click()
await w(200)
out.jumped = v.state.selection.from === a && v.state.selection.to === a + 4
out.paneStillOpen = document.querySelectorAll('.ol-body .cmt-row').length === 1
document.querySelector('.ol-body .cmt-row input[type=checkbox]').click()
await w(150)
out.doneHidden =
  document.querySelectorAll('.ol-body .cmt-row').length === 0 && app.meta.settings.comments[0].done === true
// חלון הפסקה בלשוניות
v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, a + 1)))
runCommand('para_dialog')
await w(300)
const d = document.querySelector('.dlg')
out.paraTabs = [...d.querySelectorAll('.inner-tabs .tab2')].map(b => b.textContent)
out.visiblePanels = [...d.querySelectorAll('.inner-tabs-box > .frm')].filter(p => !p.hidden).length
;[...d.querySelectorAll('.inner-tabs .tab2')].find(b => b.textContent === 'גבול ורקע').click()
await w(100)
const bsel = [...d.querySelectorAll('.inner-tabs-box > .frm:not([hidden]) select')][0]
bsel.value = 'box'
bsel.dispatchEvent(new Event('change'))
;[...d.querySelectorAll('.dlg-foot button')].find(b => b.textContent === 'החלה').click()
await w(150)
let border = null
v.state.doc.nodesBetween(a, a + 1, n => {
  if (n.isTextblock) border = n.attrs.border
})
out.border = border
// פס התראה
app.alert('t1', 'בדיקה', [
  {
    label: 'פעולה',
    run: () => {
      window.__acted = 1
    }
  }
])
out.alertShown =
  !document.querySelector('.alert-bar').classList.contains('hidden') &&
  document.querySelector('.alert-bar .ab-msg').textContent
document.querySelector('.alert-bar .ab-row .btn').click()
await w(50)
out.alertActed = window.__acted === 1 && document.querySelector('.alert-bar').classList.contains('hidden')
// שורת המצב
out.seg = [...document.querySelectorAll('.status .view-seg .seg')].map(b => b.textContent)
// "על הדף" מופיעה בתפריט רק כשהיא מופעלת בהגדרות
app.prefs.onPageUI = true
document.querySelector('.seg-more').click()
await w(150)
const mi = [...document.querySelectorAll('.menu .mi')].find(m => m.textContent.includes('על הדף'))
mi.click()
await w(600)
out.viewOnpage =
  document.body.classList.contains('onpage') &&
  document.querySelector('.seg-more').classList.contains('on') &&
  document.querySelector('.seg-more').textContent
out.layoutBtnHidden = document.querySelector('.status .wl-toggle').hidden
app.ui.setView('write')
await w(400)
out.layoutBtnBack = !document.querySelector('.status .wl-toggle').hidden
out.errors = app.errors.length
return out
