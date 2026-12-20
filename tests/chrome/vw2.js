// רושם – ניסוי Word: חלון הכתיבה כמו ש־Word יציג – שורה אחרונה במרכז מוצגת כפסקה רגילה
// (מיושרת לשני הצדדים), בתצוגה רציפה ובפריסת הדפסה; בהעדפה "full" – העיצוב המלא. העדפה ב"למפתחים", ברירת המחדל במזלג: 'word'.
const { app } = await import('ky/src/ctx.js')
const M = await import('ky/src/doc/model.js')
const F = await import('ky/src/io/fileops.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const long = 'טקסט ארוך לבדיקת השורה האחרונה של הפסקה. '.repeat(12)
F.addTab(
  F.makeTab(
    S.nodes.doc.create(null, [S.nodes.paragraph.create({ id: 'lc', lastCenter: true }, S.text(long))]),
    M.newDocMeta('תצוגה')
  )
)
await w(1500)
const look = () => {
  const lc =
    document.querySelector('.editor-pane p[data-id="lc"], .editor-pane p#lc') ||
    [...document.querySelectorAll('.editor-pane .ky-doc p')][0]
  return {
    body: document.body.classList.contains('word-view'),
    lastCenter: lc && getComputedStyle(lc).textAlignLast
  }
}
const o = { defaultPref: app.prefs.writeView }
o.word = look()
app.prefs.writeView = 'full'
app.applyTheme()
await w(800)
o.full = look()
app.prefs.writeView = 'word'
app.applyTheme()
await w(800)
o.back = look()
// פריסת הדפסה: אותו דבר בעמודים של חלון הכתיבה
app.ui.writeLayout('pages')
await w(2500)
o.pages = look()
app.prefs.writeView = 'full'
app.applyTheme()
await w(1500)
o.pagesFull = look()
app.prefs.writeView = 'word'
app.applyTheme()
return o
