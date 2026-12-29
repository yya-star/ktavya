// הזחת שורה שנייה בפסקה של שורה אחת לא מוסיפה רווח מתחתיה, בשני המנועים; בפסקה ארוכה ההזחה נשארת
const { app } = await import('ky/src/ctx.js')
const { userPrefs } = await import('ky/src/ctx/prefs.js')
const M = await import('ky/src/doc/model.js')
const F = await import('ky/src/io/fileops.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const wait = ms => new Promise(r => setTimeout(r, ms))
const words = 'מילים לבדיקת המרווחים בין הפסקאות בעמוד הזה '
const p = (text, attrs = {}) => S.nodes.paragraph.create({ id: newId(), ...attrs }, S.text(text))
const rectOf = text => {
  const walker = document.createTreeWalker(document.querySelector('.pages-pane'), NodeFilter.SHOW_TEXT)
  for (let n; (n = walker.nextNode());) {
    const i = n.data.indexOf(text)
    if (i < 0) continue
    const r = document.createRange()
    r.setStart(n, i)
    r.setEnd(n, i + text.length)
    return r.getBoundingClientRect()
  }
}
const o = {}
for (const engine of ['book', 'lines']) {
  userPrefs.prefs.layoutEngine = engine
  const meta = M.newDocMeta('מרווחים')
  meta.settings.printLayout = false
  const kids = [
    p('א. פסקה קצרה', { indent2: true }),
    p('ב. פסקה קצרה'),
    p('ג. ' + words.repeat(6), { indent2: true }),
    p('ד. סוף')
  ]
  F.addTab(F.makeTab(S.nodes.doc.create(null, kids), meta))
  app.ui.setView('split')
  for (let i = 0; i < 40 && !rectOf('ד. סוף'); i++) await wait(100)
  await wait(600)
  const [a, b, c] = ['א. פ', 'ב. פ', 'ג. מ'].map(rectOf)
  const long = document.createRange()
  const el = [...document.querySelectorAll('.pages-pane p')].find(x => x.textContent.startsWith('ג. '))
  long.selectNodeContents(el)
  // כל המלבנים של השורה השנייה (במנוע השורות – גם של תיבת השורה): הטקסט מתחיל במקום הפנימי ביותר
  const row = [...long.getClientRects()].filter(r => r.width > 30 && Math.abs(r.top - c.top - (c.height ? 14 : 0)) < 4)
  const start = Math.min(...row.map(r => r.right))
  o[engine] = { same: Math.abs(b.top - a.top - (c.top - b.top)) < 1, indented: c.right - start > 5 }
}
return o
