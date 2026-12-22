// מסלולי קובץ, חלון טיוטות, סיור והתראות. אין כתיבה לקובץ או המרה בפועל.
const { userPrefs } = await import('ky/src/ctx/prefs.js')
const { docState } = await import('ky/src/ctx/doc.js')
const { store } = await import('ky/src/io/storage.js')
const { startTour, endTour } = await import('ky/src/ui/shell/whatsnew.js')
const { AlertBar } = await import('ky/src/ui/shell/alertbar.js')
const { openBackstage } = await import('ky/src/ui/shell/backstage.js')
const { RIBBON } = await import('ky/src/ui/shell/ribbon/tabs.js')
const { libraryDialog } = await import('ky/src/ui/dialogs/versions.js')
const q = s => document.querySelector(s)
const key = (key, shiftKey = false) =>
  document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key, shiftKey, bubbles: true, cancelable: true }))
const frame = () => new Promise(resolve => requestAnimationFrame(resolve))
const prefs = userPrefs.prefs
const original = { uxFiles: prefs.uxFiles, toured: prefs.toured }
const { allDrafts, getDraft } = store
const hidden = prefs.ribbon.hidden
const hide = document.createElement('style')
hide.textContent = '.note-strip {display:none !important}'
const result = {}
try {
  prefs.uxFiles = true
  document.head.append(hide)
  const origin = q('.savestate')
  origin.focus()
  startTour()
  const first = q('.tour-box p').textContent
  q('.tour-box .pri').click()
  const next = q('.tour-box p').textContent
  result.skipsHidden = next !== first && !next.includes('מערכת הביאורים')
  result.refocus = document.activeElement === q('.tour-box .pri')
  q('.tour-box button').click()
  result.back = q('.tour-box p').textContent === first
  const steps = []
  while (q('.tour-box') && steps.length < 8) {
    steps.push(q('.tour-n').textContent)
    q('.tour-box .pri').click()
  }
  result.count = steps.length > 1 && steps.every((s, i) => s === i + 1 + ' / ' + steps.length)
  result.restore = !q('.tour') && document.activeElement === origin
  hide.remove()

  const bar = new AlertBar()
  const messages = () => [...bar.el.querySelectorAll('.ab-msg')].map(el => el.textContent).join(',')
  bar.show('save:a', 'save')
  bar.show('draft:a', 'draft')
  bar.show('notice', 'other', [], { tab: null, kind: 'info' })
  bar.show('save:b', 'hidden', [], { tab: {} })
  result.priority = messages() === 'save,draft'
  bar.el.querySelector('.ab-more').click()
  result.expanded = messages() === 'save,draft,other'

  const tab = RIBBON.find(t => t.id === 'file')
  prefs.ribbon.hidden = [...hidden, 'print_booklet']
  openBackstage(tab, () => {})
  const buttons = [...document.querySelectorAll('.backstage button')]
  buttons.at(-1).focus()
  key('Tab')
  result.wrap = document.activeElement === buttons[0]
  key('Tab', true)
  result.wrapBoth = result.wrap && document.activeElement === buttons.at(-1)
  const group = id => q('.backstage [data-cmd="' + id + '"]').closest('[role="group"]')
  result.split = !!group('print') && !!group('export_docx') && group('print') !== group('export_docx')
  result.hidden = !q('.backstage [data-cmd="print_booklet"]')
  key('Escape')
  result.escape = !q('.backstage')
  result.word = q('.wb-convert').title.includes('יחליף את לשונית')

  store.allDrafts = async () => [
    { docId: 'missing-test', title: 'missing', modified: '2026-02-01' },
    { docId: docState.tab.docId, title: 'existing', modified: '2026-01-01' }
  ]
  store.getDraft = async id => (id === 'missing-test' ? undefined : getDraft.call(store, id))
  await libraryDialog()
  const open = name => q('.dlg .tbl button[aria-label$="' + name + '"]').click()
  open('missing')
  await frame()
  result.failed = !!q('.dlg [role="status"]')?.textContent.includes('לא נפתחה')
  open('existing')
  await frame()
  result.closed = !q('.dlg')

  prefs.uxFiles = false
  bar.draw()
  result.oldAlerts = messages() === 'draft,other' && !bar.el.querySelector('.ab-more')
  openBackstage(tab, () => {})
  result.oldFile = !group('print') && !group('export_docx')
  q('.bs-back').click()
  await libraryDialog()
  open('existing')
  await frame()
  result.oldDrafts = !!q('.dlg')
} finally {
  hide.remove()
  endTour()
  q('.bs-back')?.click()
  q('.dlg-x')?.click()
  Object.assign(store, { allDrafts, getDraft })
  Object.assign(prefs, original)
  prefs.ribbon.hidden = hidden
}
return result
