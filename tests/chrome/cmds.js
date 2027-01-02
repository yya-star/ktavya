// מריץ כל פקודה רשומה על מסמך קבוע ובודק שאין שגיאה, מה נפתח ומה השתנה
// העלון מודול כבוי כברירת מחדל – כאן בודקים את כל הפקודות, כולל העלון
{
  const { app } = await import('ky/src/ctx.js')
  app.prefs.modules = { leaflet: true }
}
const { app } = await import('ky/src/ctx.js')
const { commands, runCommand } = await import('ky/src/commands.js')
const { example } = await import('ky/src/doc/examples.js')
const { makeTab, addTab } = await import('ky/src/io/fileops.js')
const { TextSelection } = await import('prosemirror-state')
const wait = ms => new Promise(r => setTimeout(r, ms))
window.print = () => {}
window.alert = () => {}
window.confirm = () => true
window.prompt = () => null
// במחשב שיש בו קול עברי ההקראה מתחילה, ובלי קול נפתח הסבר. בלי קולות התוצאה זהה בכל מחשב
if (window.speechSynthesis) speechSynthesis.getVoices = () => []
window.showOpenFilePicker = async () => {
  throw new DOMException('abort', 'AbortError')
}
window.showSaveFilePicker = window.showOpenFilePicker
window.showDirectoryPicker = window.showOpenFilePicker
HTMLInputElement.prototype.click = function () {}
HTMLAnchorElement.prototype.click = function () {
  window.__dl = (window.__dl || 0) + 1
}
// doc_final נועלת את המסמך, וכל הפקודות שאחריה לא היו משנות דבר (v392reviewinfo בודקת אותה)
// גזירה עוברת דרך execCommand, שהדפדפן מתיר רק זמן קצר אחרי פעולת משתמש – התוצאה תלויה בתזמון
const skip = new Set(
  (window.SKIPC || '').split(',').concat(['close_tab', 'print', 'press', 'cut', 'doc_final', 'doc_next', 'doc_prev'])
)
const errs = []
window.addEventListener('error', e => errs.push(String(e.message)))
window.addEventListener('unhandledrejection', e =>
  errs.push('rej:' + String((e.reason && e.reason.message) || e.reason))
)
const ex = example('writing')
addTab(makeTab(ex.doc, ex.meta))
await wait(800)
const base = app.view.state.doc
const reset = () => {
  for (const d of document.querySelectorAll('.dlg-back,.float-panel')) d.remove()
  for (const d of document.querySelectorAll('.menu,.dropdown,.palette-back,.ctxmenu')) d.remove()
  if (app.notePanel && app.notePanel.close)
    try {
      app.notePanel.close()
    } catch (e) {}
  const v = app.view
  let tr = v.state.tr.replaceWith(0, v.state.doc.content.size, base.content)
  let pos = null
  tr.doc.descendants((n, p) => {
    if (pos == null && n.isTextblock && n.type.name === 'paragraph' && n.textContent.length > 20) {
      pos = p + 5
      return false
    }
  })
  tr = tr.setSelection(TextSelection.create(tr.doc, pos, pos + 6))
  v.dispatch(tr)
  v.focus()
}
/** שמות החלונות הפתוחים */
const opened = () => [...document.querySelectorAll('.dlg')].map(d => d.getAttribute('aria-label')).join('|')
const out = {}
const ids = [...commands.keys()].sort()
for (const id of ids) {
  if (skip.has(id)) {
    out[id] = 'skip'
    continue
  }
  try {
    reset()
  } catch (e) {
    out[id] = 'RESET ' + e.message
    continue
  }
  if (app.tab == null || !app.view) {
    out[id] = 'notab'
    continue
  }
  const e0 = errs.length,
    d0 = app.view.state.doc,
    tabs0 = app.tabs.length,
    dl0 = window.__dl || 0,
    view0 = document.body.className
  let r
  try {
    r = await Promise.race([Promise.resolve(runCommand(id)), wait(8000).then(() => 'pending')])
  } catch (e) {
    r = 'THROW ' + e.message
  }
  await wait(/^pl_|fill_page|press|layout/.test(id) ? 3500 : 120) // פקודות ליטוש מחכות לעימוד ומשנות את המסמך אחר כך
  // חלון שנטען רק בפתיחה הראשונה נפתח מאוחר במחשב עמוס, והיה נרשם על הפקודה הבאה.
  // פקודה שצפוי לה חלון מחכה לו; פקודה שעוד לא רשומה בתוצאות מחכה עד שהדף פנוי
  const want = window.EXPECTED[id]?.match(/dlg:([^;]*?)(?: ;|$)/)?.[1]
  if (want != null) {
    const limit = performance.now() + 10000
    while (opened() !== want && performance.now() < limit) await wait(25)
  } else if (!(id in window.EXPECTED)) await settle(0)
  const dlg = opened()
  const res = []
  if (typeof r === 'string' && r.startsWith('THROW')) res.push(r)
  if (errs.length > e0) res.push('ERR ' + errs.slice(e0).join(' / ').slice(0, 200))
  if (dlg) res.push('dlg:' + dlg)
  if (!app.view.state.doc.eq(d0)) res.push('doc')
  if (app.tabs.length !== tabs0) res.push('tabs' + (app.tabs.length - tabs0))
  if ((window.__dl || 0) > dl0) res.push('download')
  out[id] = res.join(' ;') || '-'
  if (app.tabs.length > tabs0 + 2) {
    /* keep moderate */
  }
}
return { n: ids.length, errors: Object.entries(out).filter(([k, v]) => /THROW|ERR/.test(v)), out }
