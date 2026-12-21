// פריסת הדפסה – שורת כותרת של טבלה שחוזרת בכל עמוד, כותרות צד בשוליים החיצוניים בשוליים מראה,
// כותרת רצה שלא נכנסת לשטח הטקסט; בעימוד התורני במשנה ברורה ובגמרא בלי קו מעל ההערות כברירת מחדל;
// אות פתיחה נשמרת ל־Word (w:framePr w:dropCap) וחוזרת בפתיחה.
const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const F = await import('ky/src/io/fileops.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const PL = await import('ky/src/ui/pages/printlayout.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const p = t => S.nodes.paragraph.create({ id: newId() }, S.text(t)),
  long = 'והנה בגמרא מבואר שהדין כך הוא, ואף שיש מקום לומר אחרת, מכל מקום העיקר כדברי הראשונים. '
// הבדיקה – הדפסה של דפי הכתיבה, לא "עימוד בסיסי" של חיבור חדש
const open = async (kids, meta) => {
  delete meta.settings.plPaginate
  F.addTab(F.makeTab(S.nodes.doc.create(null, kids), meta))
  app.ui.setView('write')
  await w(3000)
}
const heights = () => {
  const pw = app.pageWrite,
    g = pw.geom(),
    r = pw.ratio()
  let top = pw.paper.getBoundingClientRect().top
  return pw.pages.every(pg => {
    const e = pw.pageEls.get(pg.uid)
    const hh = (e.foot.getBoundingClientRect().bottom - top) / r
    top = e.gap.getBoundingClientRect().bottom
    return Math.abs(hh - g.H) <= 2.5
  })
}
const o = {},
  prev = app.prefs.newDocLayout
app.prefs.newDocLayout = 'print'
const prevWL = app.prefs.writeLayout
app.ui.writeLayout('pages')
// 1. טבלה ארוכה עם שורת כותרת
const hdr = S.nodes.table_row.create(
  null,
  ['מס׳', 'תיאור', 'הערה'].map(x => S.nodes.table_header.create(null, p(x)))
)
const rows = [hdr]
for (let i = 1; i <= 70; i++)
  rows.push(
    S.nodes.table_row.create(
      null,
      [String(i), 'שורה ' + i + (i % 7 == 0 ? ' ' + long : ''), '—'].map(x => S.nodes.table_cell.create(null, p(x)))
    )
  )
await open([p(long.repeat(6)), S.nodes.table.create(null, rows), p(long)], PL.applyNewDocLayout(newDocMeta('טבלה')))
let pw = app.pageWrite
const brks = pw.pages.filter(x => x.brk && x.brk.row).length
const reps = [...app.view.dom.querySelectorAll('tr.pw-w table.pw-headrep')]
o.headRepeats = brks >= 2 && reps.length === brks && reps.every(t => t.textContent.includes('תיאור'))
o.headCols = (() => {
  const real = [...app.view.dom.querySelector('table:not(.pw-headrep)').rows[0].cells].map(c =>
      Math.round(c.getBoundingClientRect().width)
    ),
    rep = (reps[0] ? [...reps[0].rows[0].cells] : []).map(c => Math.round(c.getBoundingClientRect().width))
  return rep.length === real.length && real.every((x, i) => Math.abs(x - rep[i]) <= 2)
})()
o.headHeights = heights()
const { printCurrent } = await import('ky/src/ui/pages/printmode.js')
// afterprint clears the sheets in headless Chromium. Inspect them at print time.
const nativePrint = window.print
o.headInPrint = false
window.print = () => {
  const copies = [...document.querySelectorAll('#print-root .standard-sheet table.pw-headrep')]
  o.headInPrint = brks >= 2 && copies.length >= brks && copies.every(t => t.textContent.includes('תיאור'))
}
try {
  await printCurrent()
} finally {
  window.print = nativePrint
  window.dispatchEvent(new Event('afterprint'))
}
// 2. כותרות צד בשוליים החיצוניים (צריך לבחור – ברירת המחדל בימין) בשוליים מראה: בעמוד אי־זוגי משמאל לטקסט, בזוגי מימין
const meta = PL.applyNewDocLayout(newDocMeta('צד'))
meta.layout.page.mirror = true
meta.settings.sideHead = { side: 'outer' }
const side = meta.systems.find(s => s.role === 'side')
const kids = []
for (let i = 0; i < 14; i++)
  kids.push(
    S.nodes.paragraph.create({ id: newId() }, [
      ...(i % 2 ? [] : [S.nodes.note.create({ id: newId('n'), sys: side.id }, S.text('כותרת צד ' + (i + 1)))]),
      S.text(long.repeat(4))
    ])
  )
await open(kids, meta)
pw = app.pageWrite
const pr = pw.paper.getBoundingClientRect(),
  ratio = pw.ratio(),
  tops = pw.pages.map((x, k) => (pw.pageTop(k) - pr.top) / ratio),
  txt = app.view.dom.getBoundingClientRect()
const where = [...document.querySelectorAll('.pw-margin .pw-side')].map(e => {
  const r = e.getBoundingClientRect(),
    y = (r.top - pr.top) / ratio
  let k = 0
  while (k + 1 < tops.length && tops[k + 1] <= y) k++
  return [k, r.right <= txt.left + 1 ? 'l' : r.left >= txt.right - 1 ? 'r' : 'in']
})
o.sideOdd = where.filter(x => x[0] % 2 === 0).every(x => x[1] === 'l') && where.some(x => x[0] === 0)
o.sideEven = where.filter(x => x[0] % 2 === 1).every(x => x[1] === 'r') && where.some(x => x[0] === 1)
// 3. כותרת רצה בשוליים עליונים קטנים – מעל הטקסט
const m3 = PL.applyNewDocLayout(newDocMeta('קטן'))
m3.layout.page.top = 8
m3.layout.page.header = true
m3.layout.page.headerRule = true
await open([S.nodes.heading.create({ id: newId(), level: 1 }, S.text('חיבור חדש')), p(long.repeat(30))], m3)
pw = app.pageWrite
const hd = document.querySelector('.pw-head'),
  h1 = app.view.dom.querySelector('h1')
o.headAboveText =
  !!hd &&
  hd.getBoundingClientRect().bottom <= pw.paper.getBoundingClientRect().top + pw.geom().top * pw.ratio() + 0.5 &&
  hd.getBoundingClientRect().bottom <= h1.getBoundingClientRect().top
// 3ב. הזחת שורה שנייה בפסקה של שורה אחת לא מזיחה את הפסקה שאחריה
await open(
  [S.nodes.paragraph.create({ id: newId(), indent2: true }, S.text('והנה בגמרא מבואר שהדין')), p(long.repeat(3))],
  PL.applyNewDocLayout(newDocMeta('הזחה'))
)
o.indentOneLine = (() => {
  const q = [...app.view.dom.querySelectorAll('p')][1],
    r = document.createRange()
  r.selectNodeContents(q)
  const rs = [...r.getClientRects()].filter(x => x.width > 3)
  const top = Math.min(...rs.map(x => x.top)),
    first = rs.filter(x => x.top < top + 5)
  return Math.abs(Math.max(...first.map(x => x.right)) - q.getBoundingClientRect().right) < 3
})()
// 4. מפריד בעימוד התורני: במשנה ברורה ובגמרא בלי קו (גם כשבפריסת ההדפסה יש), ברגיל כמו המפריד הכללי
const NL = await import('ky/src/doc/notelook.js')
const mm = newDocMeta('א')
o.toraniRule =
  ['mb', 'gemara', 'regular']
    .map(t => {
      mm.layout.template = t
      return NL.toraniRuleStyle(mm)
    })
    .join() === 'none,none,torah'
mm.settings.toraniRule = 'full'
mm.layout.template = 'mb'
o.toraniRuleSet = NL.toraniRuleStyle(mm) === 'full'
// 5. אות פתיחה ל־Word וחזרה
const { exportDOCX } = await import('ky/src/io/export.js')
const { readDocx } = await import('ky/src/io/docx.js')
const { zipParts } = await import('ky/src/io/docx/parts.js')
const dp = S.nodes.paragraph.create({ id: newId(), dropcap: 2 }, S.text('בְּראשית ברא אלקים את השמים ואת הארץ. ' + long))
const { blob } = exportDOCX(S.nodes.doc.create(null, [dp, p('פסקה שנייה')]), newDocMeta('אות'), {})
const buf = await blob.arrayBuffer()
const xml = new XMLSerializer().serializeToString(await zipParts(buf)('word/document.xml'))
o.dropXml = /<w:framePr w:dropCap="drop" w:lines="2"/.test(xml)
const back = await readDocx(buf),
  f0 = back.doc.firstChild
o.dropBack = f0.attrs.dropcap === 2 && f0.textContent.startsWith('בְּראשית') && back.doc.childCount === 2
app.ui.setView('write')
app.prefs.newDocLayout = prev
app.ui.writeLayout(prevWL)
return o
