// סידור ראש המסך (visualTop): חיפוש אחד וגלגל שיניים אחד בכל מראה, ומפת הכלים כתצוגה בתוך מרכז הפקודות
const { app } = await import('ky/src/ctx.js')
const { openPalette } = await import('ky/src/ui/shell/palette.js')
const { makeTab, addTab } = await import('ky/src/io/fileops.js')
const { schema } = await import('ky/src/doc/schema.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
addTab(
  makeTab(schema.nodes.doc.create(null, [schema.nodes.paragraph.create(null, schema.text('בדיקה'))]), newDocMeta())
)
const w = (ms = 120) => new Promise(r => setTimeout(r, ms))
const all = s => [...document.querySelectorAll(s)]
const q = s => document.querySelector(s)
const count = s => all(s).filter(x => x.getClientRects().length).length
const top = () => ({
  search: count('.tb-search, .ux-find-command'),
  gear: count('.qa-cmd[data-cmd=settings], .rtab-gear'),
  map: count('.va-map')
})
const set = async change => {
  Object.assign(app.prefs, change)
  app.applyTheme()
  app.emit('qa')
  app.emit('ribbon')
  await w()
}
const key = k =>
  q('.palette input').dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }))
const mode = name => all('.pl-mode').find(b => b.textContent === name)
const type = text => {
  q('.palette input').value = text
  q('.palette input').dispatchEvent(new Event('input'))
}
const o = { width: innerWidth >= 780 }
await set({ look: 'office' })
o.office = top()
await set({ look: 'classic' })
o.classic = top()
await set({ look: 'office', qa: ['save'] })
o.noQaSettings = top()
await set({ qa: ['save', 'settings'] })

openPalette()
o.listFirst = count('.pl-list') === 1 && count('.palette .va-grid') === 0
mode('מפת הכלים').click()
o.map = count('.pl-list') === 0 && count('.palette .va-grid section') > 0
o.places = all('.palette .va-nav button')
  .map(b => b.dataset.section)
  .includes('home')
type('טבלה')
o.filtered = count('.palette .va-grid [data-action]') > 0
key('Enter')
o.enterOnlyFocuses = !!q('.palette') && document.activeElement.matches('.va-grid [data-action]')
type('קקקקק')
o.empty = q('.palette .va-grid').textContent
type('')
q('.palette .va-nav [data-section=insert]').click()
const reveal = q('.palette .va-reveal:not(:disabled)')
reveal.click()
await w()
o.revealed = !q('.palette') && app.prefs.ribbonTab === 'insert' && !!q('.ribbon .va-target')
openPalette()
mode('מפת הכלים').click()
mode('הכל').click()
o.back = count('.pl-list') === 1 && count('.palette .va-grid') === 0
key('Escape')
o.closed = !q('.palette')

await set({ visualTop: false })
o.off = top()
openPalette()
o.offNoMap = !mode('מפת הכלים')
key('Escape')
return o
