// בדיקת מתג עצמאי, מצבי בחירה ואי־שינוי בגאומטריית הדף המוצג.
const { app } = await import('ky/src/ctx.js')
const { docState } = await import('ky/src/ctx/doc.js')
const { headersDialog } = await import('ky/src/ui/dialogs/headers.js')
const { columnsDialog } = await import('ky/src/ui/dialogs/columns.js')
const { pageSetupDialog } = await import('ky/src/ui/dialogs/pagesetup.js')
const { chooseTable } = await import('ky/src/ui/dialogs/table.js')
const { printReadyWizard } = await import('ky/src/ui/pages/printready.js')
const { dialog } = await import('ky/src/ui/dom.js')
const { el } = await import('ky/src/util.js')
const previous = { ...app.prefs }
const dlg = () => [...document.querySelectorAll('.dlg')].at(-1)
const get = s => dlg().querySelector(s)
const toggle = on => {
  app.prefs.visualLayoutDialogs = on
  app.applyTheme()
}
const close = () => get('.dlg-x').click()
const style = s => getComputedStyle(get(s))
const size = s => {
  const { width, height } = get(s).getBoundingClientRect()
  return [width, height]
}
const same = (a, b) => a.every((n, i) => Math.abs(n - b[i]) < 0.1)
const out = {}
try {
  app.prefs.look = 'office'
  app.prefs.lookLab = false
  app.prefs.theme = 'dark'
  app.prefs.visualSurfaces = true
  app.prefs.visualDialogs = true
  app.prefs.uxReferences = true
  const doc = app.view.state.doc
  const pageData = JSON.stringify(docState.meta.layout.page)
  toggle(false)
  headersDialog()
  const baseMargin = style('.hfz-block').marginBottom
  const baseHeader = size('.hfz-prev')
  toggle(true)
  out.header =
    style('.hfz-block').marginBottom === '12px' && baseMargin !== '12px' && same(baseHeader, size('.hfz-prev'))
  toggle(false)
  out.headerRollback = style('.hfz-block').marginBottom === baseMargin
  toggle(true)
  close()
  columnsDialog('notes')
  out.columns =
    get('.cols-level.on').getAttribute('aria-selected') === 'true' &&
    style('.cols-nav').gap === '4px' &&
    !!get('.notecols')
  close()
  pageSetupDialog('margins')
  out.marginGrid = style('.mg-dlg').display === 'grid'
  toggle(false)
  out.marginRollback = style('.mg-dlg').display === 'flex'
  toggle(true)
  close()
  chooseTable(() => {
    throw new Error('cancel must not create a table')
  })
  out.table =
    style('.ot-picker output').paddingTop === '8px' && get('.ot-grid').querySelectorAll('button').length === 80
  close()
  printReadyWizard()
  get('.pr-card:nth-child(2)').click()
  out.printWizard =
    get('.pr-card:nth-child(2)').getAttribute('aria-checked') === 'true' &&
    style('.pr-card.on').borderTopWidth === '1px'
  close()
  // use a fixed-size preview fixture so the test never runs a real print job.
  const preview = dialog({
    title: 'תצוגת בדיקה',
    size: 'wide pp-dlg',
    body: el(
      'div',
      { class: 'pp-body' },
      el('div', { class: 'pp-bar' }, el('span', { class: 'pp-info' }, 'עמוד 1')),
      el(
        'div',
        { class: 'pp-host' },
        el(
          'div',
          { class: 'pp-sheet', style: { width: '120px', height: '180px' } },
          el('div', { class: 'page', style: { width: '120px', height: '180px', color: '#242424' } }, 'בדיקה')
        )
      )
    ),
    buttons: [{ label: 'סגירה' }]
  })
  toggle(false)
  const before = size('.pp-sheet')
  const color = style('.pp-sheet .page').color
  const font = style('.pp-sheet .page').fontFamily
  toggle(true)
  out.preview =
    same(before, size('.pp-sheet')) &&
    style('.pp-sheet .page').color === color &&
    style('.pp-sheet .page').fontFamily === font
  preview.close()
  out.unchanged = app.view.state.doc.eq(doc) && JSON.stringify(docState.meta.layout.page) === pageData
} finally {
  while (dlg()) close()
  Object.assign(app.prefs, previous)
  app.applyTheme()
}
return out
