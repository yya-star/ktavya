// מראה אופיס: אייקוני Fluent בסרגל (היישורים וההזחות נשארים של כתביא), חיפוש בשורת הכותרת, חץ שפותח את חלון הקבוצה,
// גלריית סגנונות, "קובץ" כלשונית או כחלון מלא, קרדיט בחלון העזרה, ומעבר למראה הקלאסי בהגדרות
const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const o = {}
// הסידור בשורות לא מקפל קבוצות שלא מתקפלות במראה הקלאסי
const folded = () => [...document.querySelectorAll('.ribbon .rgroup.folded')].map(g => g.dataset.g).join(',')
const btn = id => document.querySelector('.ribbon [data-cmd="' + id + '"]')
const fluent = id => !!btn(id)?.querySelector('svg.ki-f')
app.prefs.ribbonTab = 'home'
app.emit('ribbon')
await w(300)
o.office = document.body.classList.contains('look-office')
o.pasteFluent = fluent('paste')
const officeFolded = folded()
o.alignOurs = ['align_justify', 'last_center', 'indent2'].every(id => !btn(id) || !fluent(id))
o.search = getComputedStyle(document.querySelector('.titlebar .tb-search')).display !== 'none'
// החץ בקבוצת "גופן" פותח את חלון הגופן
document.querySelector('.rgroup[data-g="h_font"] .rg-launch').click()
await w(300)
o.launcher = [...document.querySelectorAll('.dlg')].some(d => d.textContent.includes('גופן'))
document.querySelectorAll('.dlg').forEach(d => d.querySelector('.dlg-foot .btn:not(.pri)')?.click())
await w(200)
// גלריית הסגנונות: כרטיס מחיל, הסגנון שבסמן מודגש, וחלון כל הסגנונות עם חיפוש
// מתחת ל־1500 פיקסלים הגלריה מציגה שני כרטיסים כדי להישאר גלויה
o.gallery = document.querySelectorAll('.ribbon .sg .sg-card').length >= 2
const v = app.view
const { TextSelection } = await import('prosemirror-state')
let at = 0
v.state.doc.descendants((n, pos) => {
  if (!at && n.type.name === 'paragraph') at = pos + 1
})
v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, at)))
document.querySelector('.ribbon .sg-card[data-style="h1"]').click()
await w(300)
o.galleryApplies = v.state.selection.$from.parent.type.name === 'heading'
o.galleryCurrent = !!document.querySelector('.ribbon .sg-card[data-style="h1"].on')
document.querySelector('.sg-side .sg-nav:last-child').click()
await w(100)
const pop = document.querySelector('.sg-pop')
o.allStyles = pop.querySelectorAll('.sg-card').length >= 6
const q = pop.querySelector('input[type=search]')
q.value = 'כותרת'
q.dispatchEvent(new Event('input'))
o.searchHeadings = pop.querySelectorAll('.sg-card').length === 4
document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
await w(100)
o.popClosed = !document.querySelector('.sg-pop')
// "קובץ": כלשונית רגילה כברירת מחדל, כחלון מלא כשמופעל בהגדרות
document.querySelector('[data-tab="file"]').click()
await w(100)
o.fileIsTab = !document.querySelector('.backstage') && !!document.querySelector('.ribbon [data-cmd="save"]')
document.querySelector('[data-tab="home"]').click()
await w(100)
app.prefs.fileWindow = true
document.querySelector('[data-tab="file"]').click()
await w(200)
const bs = document.querySelector('.backstage')
o.backstage = !!bs && !!bs.querySelector('[data-cmd="save"]') && !!bs.querySelector('.bs-grid [data-cmd="export_docx"]')
document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
await w(100)
o.backstageClosed = !document.querySelector('.backstage')
// קרדיט
app.ui.help()
await w(200)
o.credit = [...document.querySelectorAll('.dlg')].at(-1).textContent.includes('Microsoft Corporation')
document.querySelectorAll('.dlg').forEach(d => d.querySelector('.dlg-foot .btn')?.click())
await w(100)
// מראה קלאסי
app.prefs.look = 'classic'
app.applyTheme()
app.emit('ribbon')
await w(300)
o.classic =
  !document.body.classList.contains('look-office') && !fluent('paste') && !!btn('paste')?.querySelector('svg.ki')
o.noMoreFolding = officeFolded
  .split(',')
  .filter(Boolean)
  .every(g => folded().split(',').includes(g))
o.classicNoSearch = getComputedStyle(document.querySelector('.titlebar .tb-search')).display === 'none'
app.prefs.look = 'office'
app.applyTheme()
app.emit('ribbon')
return o
