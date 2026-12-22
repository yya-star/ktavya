// בדיקת מסגרת משותפת, לשוניות, חזרה למראה הקודם והחרגת חלונות ייעודיים.
const { app } = await import('ky/src/ctx.js')
const { services } = await import('ky/src/ctx/services.js')
const { dialog } = await import('ky/src/ui/dom.js')
const { innerTabs } = await import('ky/src/ui/dialogs/innertabs.js')
const { el } = await import('ky/src/util.js')

const check = (ok, what) => {
  if (!ok) throw new Error(what)
}
const previous = { ...app.prefs }
const originalDoc = app.view.state.doc
const shellApplied = dlg => !!getComputedStyle(dlg.box).getPropertyValue('--vd-surface').trim()
const beforeWidth = matchMedia('(max-width: 560px)').matches
let d
try {
  app.prefs.visualDialogs = true
  for (const theme of ['light', 'sepia', 'dark']) {
    app.prefs.theme = theme
    services.applyTheme()
    const input = el('input', { type: 'text', value: 'בדיקה' })
    d = dialog({
      title: 'חלון בדיקה',
      size: 'mid',
      body: innerTabs([
        ['ראשון', [el('label', { class: 'l' }, 'שם'), input]],
        ['שני', [el('label', { class: 'l' }, 'כמות'), el('input', { type: 'number', value: 1 })]]
      ]),
      buttons: [{ label: 'אישור', cls: 'pri' }, { label: 'ביטול' }]
    })
    const get = sel => d.box.querySelector(sel)
    const tabs = [...d.box.querySelectorAll('.tab2')]
    const panels = [...d.box.querySelectorAll('.inner-tabs-box > .frm')]
    check(shellApplied(d), 'shell ' + theme)
    check(parseFloat(getComputedStyle(input).minHeight) >= 32, 'input hit target')
    check(parseFloat(getComputedStyle(get('.dlg-head .dlg-x')).width) === 32, 'close hit target')
    check(parseFloat(getComputedStyle(get('.dlg-foot .pri')).minHeight) >= 34, 'primary hit target')
    const tracks = getComputedStyle(panels[0]).gridTemplateColumns.split(' ')
    check(tracks.length === (beforeWidth ? 1 : 2), 'form columns')
    check(getComputedStyle(tabs[0]).backgroundColor !== getComputedStyle(tabs[1]).backgroundColor, 'selected state')
    tabs[1].click()
    check(panels[0].hidden && !panels[1].hidden && !panels[0].getClientRects().length, 'hidden panel')
    input.value = 'טיוטה'
    app.prefs.visualDialogs = false
    services.applyTheme()
    check(!shellApplied(d), 'independent off')
    app.prefs.visualDialogs = true
    services.applyTheme()
    tabs[0].click()
    check(!panels[0].hidden && panels[1].hidden && input.value === 'טיוטה', 'draft preserved')
    d.close()
    d = null
  }
  for (const size of ['settings', 'style-manager', 'wide pp-dlg', 'layout-trial', 'pdf-preview']) {
    d = dialog({ title: 'בדיקת החרגה', size, body: el('p', {}, 'דוגמה') })
    check(!shellApplied(d), 'excluded ' + size)
    d.close()
    d = null
  }
  check(app.view.state.doc.eq(originalDoc), 'document unchanged')
} finally {
  d?.close()
  Object.assign(app.prefs, previous)
  services.applyTheme()
}
return { ok: true }
