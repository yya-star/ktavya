// זמן עימוד מלא של הדוגמה הגדולה ביותר. האטה חריגה (פי ~3 מהזמן שנמדד ב־3.41) נתפסת כמו שינוי בעימוד.
// הזמן עצמו (ms) לא נכנס להשוואה – רק אם עבר את הגבול. נמדד בחלון headless; במחשב איטי במיוחד אפשר להגדיל את LIMIT.
const { layoutDocument } = await import('ky/src/layout/layout.js')
const { example, catalog } = await import('ky/src/doc/examples.js')
// נמדד ב־3.41 (Windows, headless): large 443ms (26 עמ'), columns 223, parallel 67, השאר עד 31. הגבול – בערך פי 4 (הרצה מקבילית מאטה)
const LIMIT = { large: 1800, columns: 1000, parallel: 400 },
  DEF = 300
let m = document.getElementById('T-m')
if (!m) {
  m = document.createElement('div')
  m.id = 'T-m'
  m.style.cssText = 'position:absolute;left:-30000px;top:0'
  document.body.append(m)
}
let o = document.getElementById('T-out')
if (!o) {
  o = document.createElement('div')
  o.id = 'T-out'
  o.style.cssText = 'position:absolute;left:0;top:0;z-index:99999;background:#888'
  document.body.append(o)
}
const out = {},
  times = {}
for (const [k] of catalog) {
  const e = example(k)
  await layoutDocument(e.doc, e.meta, m, o) // חימום (גופנים, מטמון)
  const t0 = performance.now()
  const r = await layoutDocument(e.doc, e.meta, m, o)
  times[k] = Math.round(performance.now() - t0)
  out[k] = { pages: r.pages.length }
}
const big = Object.entries(out).sort((a, b) => b[1].pages - a[1].pages)[0][0]
const slow = Object.keys(times).filter(k => times[k] > (LIMIT[k] || DEF))
return { big, pages: out[big].pages, slow, ms: times }
