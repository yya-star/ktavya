const { app } = await import('ky/src/ctx.js')
const wait = (ms = 80) => new Promise(r => setTimeout(r, ms))
const out = {}
const q = s => document.querySelector('.dlg.settings ' + s)
const all = s => [...document.querySelectorAll('.dlg.settings ' + s)]
const nav = topic => q('[data-topic="' + topic + '"]').click()
const sec = id => q('[data-section-id="' + id + '"]').click()
const page = () => all('[data-settings-section]:not(.section-excluded)').map(n => n.dataset.settingsSection)
const label = text => all('label.l').find(n => n.firstChild.textContent.trim() === text)
const search = text => {
  const s = q('.set-search')
  s.focus()
  s.value = text
  s.dispatchEvent(new Event('input', { bubbles: true }))
}
const key = (node, k) => node.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }))
const hit = text => all('.set-hit').find(n => n.querySelector('b').textContent === text)
const collect = () => {
  const labels = new Set()
  for (const topic of all('[data-topic]').map(n => n.dataset.topic)) {
    if (topic === 'keys' || topic === 'dev') continue
    nav(topic)
    all('label.l').forEach(n => labels.add(n.firstChild.textContent.trim()))
  }
  return labels
}
await app.file.newDoc('plain')
const prev = { ...app.prefs }
app.prefs.officeRibbon = false
app.ui.settings()
await wait()
const legacy = collect()
q('.dlg-x').click()
app.prefs.officeRibbon = true
const dlg = app.ui.settings()
await wait()
out.topics = all('[data-topic]').map(b => b.dataset.topic)
out.modern = dlg.box.classList.contains('settings-organized')
const modern = collect()
out.missing = [...legacy].filter(n => n && !modern.has(n)).sort()
nav('write')
out.typing = page()[0] === 'typing' && !!label('מספור אוטומטי') && !label('מספור אוטומטי').closest('.section-excluded')
sec('paste')
out.paste = page()[0] === 'paste' && !label('אפשרויות הדבקה').closest('.section-excluded')
nav('files')
const fileRows = all('label.l').filter(n =>
  /שמירה אוטומטית לקובץ|פתיחת מסמכי Word|בפתיחת התוכנה/.test(n.firstChild.textContent)
)
out.fileControls = page()[0] === 'open-save' && fileRows.length === 3
const auto = app.prefs.autosaveMin
const select = label('שמירה אוטומטית לקובץ').nextElementSibling
select.value = String(auto === 15 ? 2 : 15)
select.dispatchEvent(new Event('change', { bubbles: true }))
out.live = app.prefs.autosaveMin !== auto
sec('print')
out.print = page()[0] === 'print' && !label('הדפסה').closest('.section-excluded')
nav('write')
out.memory = page()[0] === 'paste'
search('מספור אוטומטי')
key(q('.set-search'), 'ArrowDown')
out.arrow = document.activeElement === hit('מספור אוטומטי')
document.activeElement.click()
out.findTyping = page()[0] === 'typing' && !!q('.set-found')
search('כותרות צד')
hit('כותרות צד').click()
out.findHeads = page()[0] === 'notes' && !!q('.set-found') && !q('.set-found').closest('.section-excluded')
search('שוליים (מ')
const margin = all('.set-hit').find(n => n.querySelector('b').textContent.startsWith('שוליים (מ'))
margin.click()
const lbl = all('label.l').find(n => n.firstChild.textContent.startsWith('שוליים (מ'))
const top = lbl.nextElementSibling.querySelector('input')
const marginBefore = app.meta.layout.page.top
top.value = '42'
top.dispatchEvent(new Event('change', { bubbles: true }))
out.findPage = page()[0] === 'page' && app.meta.layout.page.top === 42 && document.activeElement === top
nav('common')
all('.set-topic button')
  .find(n => n.textContent === 'החלפה…')
  .click()
out.commonJump = page()[0] === 'templates'
sec('page')

search('ערכת צבעים')
key(q('.set-search'), 'Escape')
out.escape = dlg.box.isConnected && q('.set-search').value === '' && page()[0] === 'page'
const picker = q('.set-topic-select')
picker.value = 'display'
picker.dispatchEvent(new Event('change', { bubbles: true }))
out.selectNav = page()[0] === 'window' && !!label('מראה הממשק')
search('כתביאאיןהגדרה')
out.empty = !all('.set-hit').length
all('.dlg-foot button')
  .find(n => n.textContent.includes('ביטול'))
  .click()
out.rollback = app.prefs.autosaveMin === auto && app.meta.layout.page.top === marginBefore
await wait()
app.prefs.visualSettings = false
const classic = app.ui.settings()
await wait()
out.classic =
  !classic.box.classList.contains('settings-organized') && classic.box.querySelectorAll('[data-topic]').length === 8
classic.box.querySelector('.dlg-x').click()
Object.assign(app.prefs, prev)
return out
