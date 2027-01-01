// "עימוד בסיסי" בטורים: מספר שורות אי־זוגי בגוף לא משאיר טור אחד קצר. פסקה אחת נשברת מחדש ברווחים מעט אחרים בין
// המילים, כמו בגיליונות של "פריסת Word". הטקסט שלם, ועימוד חוזר אחרי שינוי זהה לעימוד מחדש
const M = await import('ky/src/doc/model.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const PL = await import('ky/src/ui/pages/printlayout.js')
const { layoutDocument } = await import('ky/src/layout/layout.js')
const WORDS =
  'כל הדין שאנחנו עושים את זה כחל שכחר לחכר חכרלש חכרלד שחכרלד גחכרשל חכרלדג חכרלדגשח כרלדגח כרלגדחש כלרח כרלחג כחשגדר כחדשגרלח כ רלדחגשכ גדלכ רלגדחכ חשלרשדחכ חכ לרכח לרחכ רלחכ רלחגכ לרחגדכ לרחכ דג'.split(
    ' '
  )
const text = (n, from = 0) => Array.from({ length: n }, (_, i) => WORDS[(from + i * 7) % WORDS.length]).join(' ')
const para = (n, from) => S.nodes.paragraph.create({ id: newId() }, S.text(text(n, from)))
const div = css => {
  const e = document.createElement('div')
  e.style.cssText = css
  document.body.append(e)
  return e
}
const host = div('position:absolute;left:-30000px;top:0'),
  out = div('position:absolute;left:0;top:0')
const metaOf = (cols, change = _ => {}) => {
  const meta = M.newDocMeta('טורים')
  PL.applyNewDocLayout(meta)
  meta.layout.body.columns = cols
  change(meta)
  return meta
}
const shown = () =>
  [...out.querySelectorAll('.ln')].map(l => {
    const r = l.getBoundingClientRect()
    return { text: l.textContent, right: Math.round(r.right), top: Math.round(r.top), bottom: r.bottom }
  })
const layout = async (doc, meta, reuse = {}) => {
  await layoutDocument(doc, meta, host, out, { reuse })
  return shown()
}
// ההפרש בין הטורים בעמוד האחרון, בפיקסלים
const gap = async (doc, meta) => {
  const lines = await layout(doc, meta),
    last = [...out.querySelectorAll('.page')].at(-1)?.getBoundingClientRect().top ?? -Infinity,
    ends = new Map()
  for (const l of lines) if (l.top >= last) ends.set(l.right, Math.max(ends.get(l.right) || 0, l.bottom))
  const all = [...ends.values()]
  return all.length > 1 ? Math.max(...all) - Math.min(...all) : 0
}
const bare = s => s.replace(/\s/g, '')
const whole = (doc, lines) => bare(lines.map(l => l.text).join('')) === bare(doc.textContent)
const o = { lost: 0 }

// פסקה אחת, באורכים שונים: כמה מהם לא ישרים
let uneven = 0,
  plain = 0
for (let n = 30; n < 150; n += 4) {
  const doc = S.nodes.doc.create(null, [para(n, n)])
  if ((await gap(doc, metaOf(2))) > 2) uneven++
  if (!whole(doc, shown())) o.lost++
  if (
    (await gap(
      doc,
      metaOf(2, m => (m.layout.body.alignCols = false))
    )) > 2
  )
    plain++
}
// במעטים לא מצליחים: אין בפסקה די רווחים
o.even = uneven <= 3
// מי שכיבה את יישור הטורים נשאר בלי שינוי ברווחים
o.off = plain >= 10

// כמה עמודים: שום מילה לא נעלמת, ועימוד חוזר אחרי שינוי בסוף, באמצע ובהתחלה זהה לעימוד מחדש
const paras = Array.from({ length: 40 }, (_, i) => para(25 + ((i * 13) % 60), i)),
  meta = metaOf(2),
  reuse = {}
let doc = S.nodes.doc.create(null, paras)
o.long = whole(doc, await layout(doc, meta, reuse))
o.pages = out.querySelectorAll('.page').length > 2
o.same = []
for (const at of [39, 20, 0]) {
  paras[at] = para(31, at)
  doc = S.nodes.doc.create(null, paras)
  const again = JSON.stringify(await layout(doc, meta, reuse))
  o.same.push(again === JSON.stringify(await layout(doc, meta)))
}
host.remove()
out.remove()
return o
