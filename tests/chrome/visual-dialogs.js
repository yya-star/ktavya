// בדיקת אזהרה מוצגת והחזרת הסגנון המסונן בלי החלפת העורך. להריץ גם ב־680 וב־681 פיקסלים.
const { app } = await import('ky/src/ctx.js')
const { services } = await import('ky/src/ctx/services.js')
const { openStyleManager } = await import('ky/src/ui/styles/stylemanager.js')
const visible = n => !!n?.getClientRects().length && getComputedStyle(n).visibility !== 'hidden'
const check = (test, name) => {
  if (!test) throw new Error(name)
}
app.prefs.uxSettings = false
services.applyTheme()
const d = app.ui.settings('dev')
check(visible(d.box.querySelector('.set-live-info')), 'immediate changes explained')
const toggle = [...d.box.querySelectorAll('label.l')].find(l => l.textContent.startsWith('מראה ההגדרות'))
toggle.nextElementSibling.querySelector('input').click()
check(!document.body.classList.contains('visual-settings'), 'settings off')
d.box.querySelector('.dlg-foot button:last-of-type').click()
await Promise.resolve()
check(document.body.classList.contains('visual-settings'), 'cancel restores appearance with old settings UX')
openStyleManager('para:body')
const dialog = document.querySelector('.style-manager')
const get = sel => dialog.querySelector(sel)
const form = get('.style-ed')
const search = get('.sm-search')
const original = get('.sm-title').textContent
form.dispatchEvent(new Event('input', { bubbles: true }))
search.value = 'no-such-roshem-style-332'
search.dispatchEvent(new Event('input'))
check(visible(get('.sm-head .sm-count')) && get('.sm-count').textContent.includes('מחוץ לתוצאות'), 'warning')
get('.sm-filter-alert button').click()
check(get('.sm-row.active') === document.activeElement, 'active row focused')
check(get('.style-ed') === form && get('.sm-title').textContent === original && get('.sm-status.pending'), 'draft')
check(!visible(get('.sm-filter-alert')) && !search.value, 'revealed')
if (matchMedia('(max-width: 1000px)').matches) {
  check(!visible(get('.style-preview-box')), 'preview initially collapsed')
  get('.sm-preview-toggle').click()
}
check(visible(get('.style-preview-box')), 'preview')
get('.sm-save button:not(.pri)').click()
get('.dlg-x').click()
return { ok: true }
