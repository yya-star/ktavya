// מראה קלאסי: הרצועה מסודרת בשורות מאוזנות (כמו במראה אופיס) ונמוכה; בקבוצת הסגנון – הבורר ומתחתיו "חלונית סגנונות"
const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const look = app.prefs.look
app.prefs.look = 'classic'
// הכפתור שמתחת לבורר שייך לסידור הקודם; בסידור הקבוע הוא החץ שבפינת הקבוצה (v376p)
app.prefs.visualPlaces = false
app.applyTheme()
app.prefs.ribbonTab = 'home'
app.emit('ribbon')
await w(400)
const ribbon = document.querySelector('.ribbon')
const style = [...document.querySelectorAll('.rgroup')].find(g => g.querySelector('select[data-k="styles"]'))
const sel = style.querySelector('select').getBoundingClientRect()
const pane = [...style.querySelectorAll('.rb')]
  .find(b => b.textContent.includes('חלונית סגנונות'))
  ?.getBoundingClientRect()
const o = {
  office: document.body.classList.contains('look-office'),
  rows: ribbon.querySelectorAll('.of-rows').length > 3,
  compact: ribbon.getBoundingClientRect().height <= 80,
  styleLabelHidden: getComputedStyle(style.querySelector('.lc-text')).display === 'none',
  paneUnderSelect: !!pane && pane.top >= sel.bottom - 1
}
app.prefs.look = look
app.applyTheme()
app.emit('ribbon')
return o
