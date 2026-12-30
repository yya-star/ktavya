const { app } = await import('ky/src/ctx.js')
const { recentDialog } = await import('ky/src/ui/dialogs/recent.js')
const { recentFiles } = await import('ky/src/io/fileops/recent.js')
const { openBackstage } = await import('ky/src/ui/shell/backstage.js')
const { RIBBON } = await import('ky/src/ui/shell/ribbon/tabs.js')
const q = s => document.querySelector(s)
const wait = (ms = 80) => new Promise(r => setTimeout(r, ms))
const key = (el, k) => el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }))
const search = (root, value) => {
  const inp = root.querySelector('.rc-search')
  if (!inp) return false
  inp.value = value
  inp.dispatchEvent(new Event('input'))
  return true
}
const titles = root => [...root.querySelectorAll('.rc-row .rc-name')].map(el => el.textContent)
const old = { ...app.prefs }
const files = [
  { path: 'C:/ספרים/שבת.ktav', name: 'שבת.ktav', title: 'חידושי שבת', time: 10 },
  { path: 'C:/ארכיון/עיון.docx', name: 'עיון.docx', title: 'חידושי ברכות', time: 20 },
  { path: 'C:/ספרים/מועד.ktav', name: 'מועד.ktav', title: 'הלכות מועד', time: 30 }
]
const out = {}
try {
  Object.assign(app.prefs, { recentFiles: files, uxFiles: true, familiarUi: true })
  app.applyTheme()
  recentDialog()
  await wait()
  let dlg = q('.dlg')
  const firstPin = dlg.querySelector('.rc-pin')
  firstPin.focus()
  key(firstPin, 'Enter')
  out.pinKeyDoesNotOpen = !!q('.dlg')
  if (!q('.dlg')) recentDialog()
  await wait()
  dlg = q('.dlg')
  out.search = search(dlg, 'חידושי ספרים') && titles(dlg).join() === 'חידושי שבת'
  if (out.search) {
    dlg.querySelector('.rc-pin').click()
    out.pin = recentFiles()[0].title === 'חידושי שבת' && document.activeElement === dlg.querySelector('.rc-pin')
    const remove = dlg.querySelector('.rc-remove')
    key(remove, 'Enter')
    out.removeKeyDoesNotOpen = !!q('.dlg')
    remove.click()
    out.remove = recentFiles().length === 2 && search(dlg, '') && titles(dlg).length === 2
  } else out.pin = out.removeKeyDoesNotOpen = out.remove = false
  q('.dlg-x')?.click()
  await wait()
  app.prefs.recentFiles = files
  openBackstage(
    RIBBON.find(t => t.id === 'file'),
    () => {}
  )
  const panel = q('.backstage')
  const pinPositions = [...panel.querySelectorAll('.rc-pin')].map(b => b.getBoundingClientRect().left)
  out.actionsAligned = pinPositions.length === 3 && Math.max(...pinPositions) - Math.min(...pinPositions) < 1
  out.backstage = search(panel, 'עיון.docx') && titles(panel).join() === 'חידושי ברכות'
  out.noMatch = search(panel, 'לא-קיים') && !titles(panel).length && !!panel.querySelector('.rc-empty')
  out.reset = search(panel, '') && titles(panel).length === 3
  q('.bs-back').click()
  app.prefs.uxFiles = false
  recentDialog()
  await wait()
  out.legacy = !q('.dlg .rc-search') && titles(q('.dlg')).length === 3
} finally {
  q('.bs-back')?.click()
  q('.dlg-x')?.click()
  Object.assign(app.prefs, old)
  app.applyTheme()
}
return out
