// הגדרות סגנונות: אותם פקדים כמו בטבלה, בחירת סגנון, חיפוש לשדה מדויק, עריכה וביטול.
const { app } = await import('ky/src/ctx.js')
const wait = (ms = 80) => new Promise(r => setTimeout(r, ms))
const dlg = () => [...document.querySelectorAll('.dlg')].at(-1)
const q = s => dlg().querySelector(s)
const all = s => [...dlg().querySelectorAll(s)]
const close = () => q('.dlg-x').click()
const change = (el, v) => {
  el.value = v
  el.dispatchEvent(new Event('change', { bubbles: true }))
}
const controls = root => [...root.querySelectorAll('input:not([type=button]),select,textarea')].length
const selected = () => q('[data-settings-section]:not(.section-excluded) .style-pref-card:not([hidden])')
const page = id => q('[data-section-id="' + id + '"]').click()
const label = (card, name) => [...card.querySelectorAll('label.l')].find(l => l.firstChild.textContent.trim() === name)
const field = (card, name) => {
  const n = label(card, name).nextElementSibling
  return n.matches('input,select,textarea') ? n : n.querySelector('input,select,textarea')
}
const o = {}
const previous = { ...app.prefs }
await app.file.newDoc('plain')
const before = JSON.stringify(app.meta.styles)
app.prefs.officeRibbon = false
app.ui.settings('styles')
await wait()
const legacy = all('.tbl').map(controls)
close()
Object.assign(app.prefs, { officeRibbon: true, visualSettings: true, familiarUi: true })
app.ui.settings('styles')
await wait()
o.pages = all('[data-section-id]').map(b => b.dataset.sectionId)
const modern = all('[data-settings-section] .style-pref-body').map(controls)
o.controlParity = JSON.stringify(legacy) === JSON.stringify(modern) && legacy.length === 3
const cards = () => all('[data-settings-section]:not(.section-excluded) .style-pref-card')
o.defaultOne = cards().filter(c => !c.hidden).length === 1 && selected().dataset.sectionCard === 'style-para-body'
const p = app.meta.styles.para
const second = cards()[1].dataset.sectionCard.replace('style-para-', '')
q('[data-settings-section=para-styles] .style-pref-list button:nth-child(2)').click()
o.list = selected().dataset.sectionCard === 'style-para-' + second
const originalName = p[second].name
change(field(selected(), 'שם הסגנון'), 'סגנון בדיקה')
o.rename =
  p[second].name === 'סגנון בדיקה' &&
  q('[data-settings-section=para-styles] .style-pref-option.active').textContent === 'סגנון בדיקה' &&
  all('[data-style-next] option')
    .filter(o => o.value === second)
    .every(o => o.textContent === 'סגנון בדיקה')
change(field(selected(), 'שם הסגנון'), originalName)
const targetName = p[second].name
page('heading-styles')
const picker = q('[data-settings-section=heading-styles] .style-pref-select')
change(picker, '3')
o.picker = selected().dataset.sectionCard === 'style-heading-3'
change(field(selected(), 'גודל גופן'), '23')
o.heading = app.meta.styles.heading[3].size === 23
page('char-styles')
const charId = selected().dataset.sectionCard.replace('style-char-', '')
const bold = app.meta.styles.chars[charId].bold
field(selected(), 'מודגש').click()
o.char = !!app.meta.styles.chars[charId].bold !== !!bold
const search = q('.set-search')
search.value = targetName + ' רווח אחרי פסקה'
search.dispatchEvent(new Event('input', { bubbles: true }))
const result = all('.set-hit').find(
  e => e.querySelector('b').textContent === 'רווח אחרי פסקה' && e.textContent.includes(targetName)
)
if (!result) throw Error('Style search result missing: ' + targetName)
result.click()
const found = q('.set-found')
o.search =
  selected().dataset.sectionCard === 'style-para-' + second &&
  found.closest('details').open &&
  document.activeElement === field(selected(), 'רווח אחרי פסקה')
change(field(selected(), 'רווח אחרי פסקה'), '9')
o.paragraph = p[second].spaceAfter === 9
const oldIds = Object.keys(p)
all('button')
  .find(b => b.textContent.trim() === '+ סגנון פסקה חדש')
  .click()
await wait()
const name = q('input[type=text]')
change(name, 'סגנון נוסף לבדיקה')
all('.dlg-foot button')
  .find(b => b.textContent.includes('אישור'))
  .click()
await wait()
const added = Object.keys(p).find(k => !oldIds.includes(k))
o.add = !!added && p[added].name === 'סגנון נוסף לבדיקה' && selected().dataset.sectionCard === 'style-para-' + added
all('.dlg-foot button')
  .find(b => b.textContent.includes('ביטול'))
  .click()
await wait()
o.rollback = JSON.stringify(app.meta.styles) === before
Object.assign(app.prefs, previous)
return o
