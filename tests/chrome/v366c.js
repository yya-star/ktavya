// פריסת הדפסה: ביאור ארוך במערכת בשני טורים מתחלק בין הטורים גם כשהוא עובר עמוד, ולא מתפזר על עמודים רבים
const { app } = await import('ky/src/ctx.js')
const { schema } = await import('ky/src/doc/schema.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const F = await import('ky/src/io/fileops.js')
const wait = ms => new Promise(r => setTimeout(r, ms))
const o = {}
app.ui.writeLayout?.('pages')
await wait(300)
const N = schema.nodes
const meta = newDocMeta('טורים')
meta.settings.printLayout = true
const sys = meta.systems.find(s => s.role === 'ext')
sys.pwCols = 2
const words = n =>
  Array.from({ length: n }, (_, i) => ['ועיקר', 'הדברים', 'כך', 'הוא', 'שכל', 'העוסק', 'בדבר', 'צריך'][i % 8]).join(' ')
const paras = []
for (let i = 0; i < 9; i++) paras.push(N.paragraph.create({ id: 'b' + i }, schema.text(words(110))))
// הביאור הארוך – בפסקה שבסוף העמוד הראשון, כך שהוא חייב לעבור עמוד
paras.splice(
  6,
  0,
  N.paragraph.create({ id: 'bn' }, [
    schema.text(words(40) + ' '),
    N.note.create({ id: 'long', sys: sys.id }, schema.text(words(700))),
    schema.text(' ' + words(30))
  ])
)
F.addTab(F.makeTab(N.doc.create(null, paras), meta))
await wait(3000)
const per = []
for (const [i, notes] of [...document.querySelectorAll('.pw-notes')].entries()) {
  const b = notes.querySelector(`:scope>.pw-sys[data-sys="${sys.id}"]`)
  if (!b) continue
  for (const piece of b.querySelectorAll('.pw-clip, :scope>.pw-row')) {
    const box = piece.getBoundingClientRect(),
      mid = box.left + box.width / 2
    const txt = piece.querySelector('.pw-txt')
    const lh = parseFloat(getComputedStyle(txt).lineHeight)
    const r = document.createRange()
    r.selectNodeContents(txt)
    const rows = side =>
      new Set(
        [...r.getClientRects()]
          .filter(x => x.width > 3 && x.height < lh * 1.5 && x.top >= box.top - 1 && x.bottom <= box.bottom + 1)
          .filter(x => x.left >= box.left - 1 && x.right <= box.right + 1)
          .filter(x => (side ? x.left + x.width / 2 > mid : x.left + x.width / 2 <= mid))
          .map(x => Math.round(x.top))
      ).size
    per.push({ page: i + 1, cols: piece.classList.contains('pw-clip-cols'), right: rows(true), left: rows(false) })
  }
}
o.pages = per.length
o.split = per.length > 1 && per.length <= 2
o.bothCols = per.every(p => p.right > 0 && p.left > 0)
o.balanced = per.every(p => Math.abs(p.right - p.left) <= 1)
o.clipCols = per.some(p => p.cols)
// סגנון המערכת: כשהטורים שונים מעימוד הספר – הערה עם "כמו בעימוד הספר" (לא משתנה לבד)
const { createSystemStyleEditor } = await import('ky/src/ui/styles/notestyles.js')
const main = app.meta.systems.find(s => s.role === 'main')
const bookCols = app.meta.layout.sections.find(x => x.systems.includes(main.id)).columns
const ed = createSystemStyleEditor(main)
const hint = [...ed.body.querySelectorAll('.hint')].find(h => h.querySelector('button'))
o.hint = { book: bookCols, shown: !!hint && !hint.hidden, before: main.pwCols || 1 }
hint.querySelector('button').click()
ed.apply()
o.after = main.pwCols || 1
o.hiddenAfter = hint.hidden
return o
