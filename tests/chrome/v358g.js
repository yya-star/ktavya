// גלריית הסגנונות: בתפריט הלחיצה הימנית על סגנון פסקה – "הזחת שורה שנייה" ו"שורה אחרונה במרכז", שמשנים את הסגנון
const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
app.prefs.ribbonTab = 'home'
app.emit('ribbon')
await w(300)
const card = [...document.querySelectorAll('.sg-card')].find(c => c.textContent.trim() === 'גוף')
const st = app.meta.styles.para.body
const before = { indent2: !!st.indent2, lastCenter: !!st.lastCenter }
const open = () => {
  card.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 300, clientY: 150 }))
  return [...document.querySelectorAll('.menu .mi')]
}
let items = open()
const o = { labels: items.map(m => m.textContent.trim()) }
items.find(m => m.textContent.includes('הזחת שורה שנייה')).click()
await w(100)
items = open()
items.find(m => m.textContent.includes('שורה אחרונה במרכז')).click()
await w(100)
o.after = { indent2: !!st.indent2, lastCenter: !!st.lastCenter, firstIndent: st.firstIndent }
o.changed = o.after.indent2 !== before.indent2 && o.after.lastCenter !== before.lastCenter
o.checkmarks = open().filter(m => m.textContent.startsWith('✓')).length
document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
return o
