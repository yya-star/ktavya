// הגדרות ביאורים: מעבר בין מערכות, איתור שדות מקופלים, עריכה ופעולות קיימות.
const { app } = await import('ky/src/ctx.js')
const { runCommand } = await import('ky/src/commands.js')
const wait = (ms = 80) => new Promise(r => setTimeout(r, ms))
const out = {}
const dlg = () => [...document.querySelectorAll('.dlg')].at(-1)
const q = s => dlg().querySelector(s)
const all = s => [...dlg().querySelectorAll(s)]
const click = (s, t) =>
  all(s)
    .find(e => e.textContent.trim() === t)
    .click()
const change = (n, value) => {
  n.value = value
  n.dispatchEvent(new Event('change', { bubbles: true }))
}
const find = (text, card = '') => {
  const n = q('.set-search')
  n.value = text
  n.dispatchEvent(new Event('input', { bubbles: true }))
  const h = all('.set-hit').find(
    b => b.querySelector('b').textContent === text && (!card || b.textContent.includes(card))
  )
  if (!h) throw Error('Missing search hit: ' + text + ' ' + card)
  h.click()
}
const close = () => q('.dlg-x').click()
const previous = { ...app.prefs }
Object.assign(app.prefs, { officeRibbon: true, visualSettings: true, visualNoteDialogs: true, lookLab: false })
await app.file.newDoc('mb')
const before = JSON.stringify(app.meta)
const fields = () =>
  all('.sys-form label.l')
    .map(n => n.firstChild.textContent.trim())
    .sort()
app.prefs.visualNoteDialogs = false
app.ui.settings('systems')
await wait()
const legacy = fields()
close()
app.prefs.visualNoteDialogs = true
app.ui.settings('systems')
await wait()
out.sameFields = legacy.length > 15 && JSON.stringify(legacy) === JSON.stringify(fields())
const tabs = () => all('.sys-form [role=tab]')
out.tabs = tabs().map(n => n.textContent)
const system = all('.sys-item')[1].dataset.systemId
q('[data-system-id="' + system + '"]').click()
out.selectSystem = q('.sys-item.cur').dataset.systemId === system
const sample = () => q('.sys-sample-disclosure')
if (sample().open) sample().querySelector('summary').click()
q('[data-system-id="' + system + '"]').click()
out.previewToggle = !sample().open
sample().querySelector('summary').click()
out.previewToggle &&= sample().open
click('.sys-form [role=tab]', 'מספור וסימנים')
const mark = q('select[data-system-field=mark]')
const beforeMark = q('.sys-sample-mark').textContent
const next =
  [...mark.options].find(o => o.value !== mark.value && o.value === 'num') ||
  [...mark.options].find(o => o.value !== mark.value)
change(mark, next.value)
out.preview =
  app.meta.systems.find(s => s.id === system).markFmt === next.value && q('.sys-sample-mark').textContent !== beforeMark
find('גופן הציון')
out.findTab =
  q('.sys-form [role=tab][aria-selected=true]').textContent === 'עיצוב הציון' &&
  !!q('.set-found') &&
  document.activeElement === q('select[data-system-field=font]')
find('גופן שמות המדורים')
out.findShared =
  !!q('.set-found') && document.activeElement === q('#note-title-font') && q('#note-title-font').closest('details').open
q('[data-topic=layout]').click()
q('[data-section-id=sections]').click()
const cards = () => all('.sec-accordion-card')
const second = cards()[1]
const id = second.dataset.sectionCard
const name = second.querySelector('.sec-summary-name').textContent
second.querySelector('summary').click()
await wait()
out.accordion = cards().filter(c => c.open).length === 1 && second.open
find('רוחב', name)
const found = q('.set-found')
out.findCard =
  found.closest('.sec-accordion-card').dataset.sectionCard === id &&
  found.closest('.sec-accordion-card').open &&
  found.closest('.sec-extra').open
const col = q('[data-section-card="' + id + '"] input[data-note-field=columns]')
const section = () => app.meta.layout.sections.find(s => s.id === id)
const nextCol = section().columns === 2 ? 1 : 2
change(col, String(nextCol))
out.live = section().columns === nextCol
const sectionCount = app.meta.layout.sections.length
click('button', '+ מדור חדש')
await wait()
const added = app.meta.layout.sections.at(-1)
const addedId = added.id
const addedCard = () => q('[data-section-card="' + addedId + '"]')
out.addSection = app.meta.layout.sections.length === sectionCount + 1 && addedCard().open
const donor = app.meta.layout.sections.find(s => s.id !== addedId && s.systems.length)
const sysId = donor.systems[0]
const sysName = app.meta.systems.find(s => s.id === sysId).name
const chip = card => [...card.querySelectorAll('.chip')].find(b => b.textContent === sysName)
chip(addedCard()).click()
await wait()
out.assign =
  app.meta.layout.sections
    .filter(s => s.systems.includes(sysId))
    .map(s => s.id)
    .join() === addedId &&
  chip(addedCard()).getAttribute('aria-pressed') === 'true' &&
  document.activeElement === chip(addedCard())
addedCard().querySelector('.sc-head .danger').click()
out.protectSection = app.meta.layout.sections.some(s => s.id === addedId)
addedCard().querySelector('.sc-head button[title="הזזה למעלה"]').click()
await wait()
out.reorder = app.meta.layout.sections.at(-2).id === addedId && addedCard().open
const donorCard = q('[data-section-card="' + donor.id + '"]')
donorCard.querySelector('summary').click()
await wait()
chip(donorCard).click()
await wait()
addedCard().querySelector('summary').click()
await wait()
addedCard().querySelector('.sc-head .danger').click()
out.removeSection =
  app.meta.layout.sections.length === sectionCount &&
  !app.meta.layout.sections.some(s => s.id === addedId) &&
  app.meta.layout.sections.find(s => s.id === donor.id).systems.includes(sysId)
all('.dlg-foot button')
  .find(n => n.textContent.includes('ביטול'))
  .click()
await wait()
out.rollback = JSON.stringify(app.meta) === before
runCommand('layout_settings')
await wait()
q('[data-topic=sections]').click()
out.layoutSections = cards().length === app.meta.layout.sections.length && cards().filter(c => c.open).length === 1
const toggle = q('.ly-preview-toggle')
const visible = toggle.getAttribute('aria-pressed')
toggle.click()
out.togglePreview = toggle.getAttribute('aria-pressed') !== visible && q('.ly-preview').hidden === (visible === 'true')
close()
app.ui.notesForm()
await wait()
const choices = all('[data-sec-select]')
out.singleCard = choices.length > 1 && all('.nf-card').length === 1
choices[1].click()
out.selectSection = q('.nf-card').dataset.sec === choices[1].dataset.secSelect && all('.nf-card').length === 1
const target = app.meta.layout.sections.find(s => s.id === q('.nf-card').dataset.sec)
const other = JSON.stringify(app.meta.layout.sections.filter(s => s !== target))
const preset = all('.nf-presets button').find(b => b.getAttribute('aria-pressed') === 'false')
preset.click()
out.preset =
  !!q('.nf-presets button[aria-pressed=true]') &&
  JSON.stringify(app.meta.layout.sections.filter(s => s !== target)) === other
close()
Object.assign(app.prefs, previous)
return out
