// מלאי הסרגל: כל פריט בכל לשונית, וכל פריט שמפנה לפקודה שלא קיימת
// העלון מודול כבוי כברירת מחדל – כאן בודקים את כל הפקודות, כולל העלון
{
  const { app } = await import('ky/src/ctx.js')
  // בדיקת התאימות שומרת על תמונת הסרגל הישן. ברירת המחדל החדשה נבדקת ב־ux-navigation.
  app.prefs.uxNavigation = false
  app.emit('ribbon')
  app.prefs.modules = { leaflet: true }
}
const R = await import('ky/src/ui/shell/ribbon.js')
const { commands } = await import('ky/src/commands.js')
const items = [],
  missing = []
const walk = (tab, g, it) => {
  if (typeof it === 'string') {
    if (it === '|' || it === '-') return
    const id = it.split(':')[0]
    items.push(tab + '/' + g + '/' + id)
    if (!id.startsWith('@') && !commands.has(id)) missing.push(id)
  } else if (it && it.items) {
    items.push(tab + '/' + g + '/▾' + it.menu)
    for (const x of it.items) walk(tab, g + '▾' + it.menu, x)
  }
}
for (const t of R.RIBBON || []) for (const g of t.groups) for (const it of g.items) walk(t.id, g.id, it)
// כפתורים בפועל ב־DOM: כל לשונית
const shown = {}
for (const t of document.querySelectorAll('.rtab')) {
  t.click()
  await new Promise(r => setTimeout(r, 60))
  shown[t.textContent.trim()] = [...document.querySelectorAll('.ribbon-body button, .rbody button')].filter(
    b => b.offsetParent
  ).length
}
return { n: items.length, missing, cmds: [...commands.keys()].sort(), items, shown }
