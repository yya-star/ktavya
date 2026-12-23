const { app } = await import('ky/src/ctx.js')
const { example } = await import('ky/src/doc/examples.js')
const { makeTab, addTab } = await import('ky/src/io/fileops.js')
const out = {}
for (const k of ['mb-left', 'large', 'gemara']) {
  const e = example(k)
  addTab(makeTab(e.doc, e.meta))
  app.ui.setView('pages')
  await new Promise(r => setTimeout(r, 3000))
  // מחשב עמוס: מחכים עד שהעימוד נגמר
  for (let i = 0; i < 100 && app.pv.state.running; i++) await new Promise(r => setTimeout(r, 100))
  out[k] = document.querySelectorAll('.pages-wrap article.page, article.page').length
}
// בדיקת התאימות שומרת על תמונת הסרגל הישן. ברירת המחדל החדשה נבדקת ב־ux-navigation.
app.prefs.uxNavigation = false
app.emit('ribbon')
const tabs = [...document.querySelectorAll('.rtab')].map(t => t.textContent)
for (const t of document.querySelectorAll('.rtab')) t.click()
out.tabs = tabs.length
out.brokenBtns = [...document.querySelectorAll('.rb')].filter(
  b => !b.textContent.trim() && !b.getAttribute('aria-label')
).length // כפתור אייקון SVG – נדרש aria-label
// chapter tpl command exists
const { commands } = await import('ky/src/commands.js').catch(() => ({}))
out.cmd = !!(commands && commands.get && commands.get('chapter_tpl'))
return out
