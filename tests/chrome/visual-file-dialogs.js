// בדיקת חלונות קובץ: מתג חזותי בלבד, הפקודות, המידע והמסמך נשארים ללא שינוי.
const { app } = await import('ky/src/ctx.js')
const { openBackstage } = await import('ky/src/ui/shell/backstage.js')
const { RIBBON } = await import('ky/src/ui/shell/ribbon/tabs.js')
const { newDocDialog } = await import('ky/src/ui/leaflet/newdoc.js')
const { libraryDialog } = await import('ky/src/ui/dialogs/versions.js')
const { store } = await import('ky/src/io/storage.js')
const q = s => document.querySelector(s)
const prefs = app.prefs
const before = {
  visualFileDialogs: prefs.visualFileDialogs,
  look: prefs.look,
  lookLab: prefs.lookLab,
  theme: prefs.theme
}
const previousDrafts = store.allDrafts
const activeDoc = app.view.state.doc
const result = {}
const toggle = on => {
  prefs.visualFileDialogs = on
  app.applyTheme()
}
const file = RIBBON.find(t => t.id === 'file')
const commandIds = () => [...document.querySelectorAll('.backstage button[data-cmd]')].map(b => b.dataset.cmd).join(',')
try {
  prefs.look = 'office'
  prefs.lookLab = false
  prefs.theme = 'light'
  toggle(false)
  openBackstage(file, () => {})
  const ids = commandIds()
  const oldWidth = getComputedStyle(q('.bs-side')).width
  toggle(true)
  result.sideChanged = getComputedStyle(q('.bs-side')).width !== oldWidth
  result.commandsSame = ids.length > 0 && ids === commandIds()
  toggle(false)
  result.sideRestored = getComputedStyle(q('.bs-side')).width === oldWidth
  q('.bs-back').click()

  newDocDialog('book')
  const card = q('.newdoc-card')
  const names = [...document.querySelectorAll('.newdoc-card strong')].map(n => n.textContent).join('|')
  const radius = getComputedStyle(card).borderRadius
  toggle(true)
  result.cards = getComputedStyle(card).borderRadius === '9px' && radius !== '9px'
  result.templatesSame =
    [...document.querySelectorAll('.newdoc-card strong')].map(n => n.textContent).join('|') === names
  q('.dlg-x').click()

  store.allDrafts = async () => [
    {
      docId: 'visual-file-test',
      title: 'טיוטת בדיקה',
      modified: '2026-01-01',
      fileName: 'sample.ktav',
      dirtyFile: true
    }
  ]
  await libraryDialog()
  const box = q('.file-library')
  const width = getComputedStyle(box).width
  result.libraryActions = box.querySelectorAll('.tbl button').length === 3
  prefs.theme = 'dark'
  app.applyTheme()
  result.unsaved = getComputedStyle(q('.file-library .draft-unsaved')).color === 'rgb(255, 207, 133)'
  toggle(false)
  result.libraryRestored = getComputedStyle(box).width !== width
  result.docSame = app.view.state.doc.eq(activeDoc)
} finally {
  q('.bs-back')?.click()
  q('.dlg-x')?.click()
  store.allDrafts = previousDrafts
  Object.assign(prefs, before)
  app.applyTheme()
}
return result
