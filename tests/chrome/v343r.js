// בדיקה הלוך־חזור ל־Word (io/export/roundtrip.js) על כל הדוגמאות – מה שחוזר מהקובץ זהה למקור,
// ושינוי מכוון (השמטת סדרה) מתגלה.
const { docxRoundTrip, docSummary } = await import('ky/src/io/export/roundtrip.js')
const { example, catalog } = await import('ky/src/doc/examples.js')
const o = {}
for (const c of catalog) {
  const k = c.id || c.key || c[0] || c
  const e = example(k)
  if (!e) continue
  const r = await docxRoundTrip(e.doc, e.meta, {
    modes: Object.fromEntries(e.meta.systems.map(s => [s.id, 'footnote']))
  })
  const s = docSummary(e.doc)
  o[k] = { ok: r.ok, lines: r.lines.map(x => x.slice(0, 140)), paras: s.paras.length }
}
// סדרה שהושמטה בייצוא – הבדיקה מבינה שזה מכוון ולא מתריעה; אבל הטקסט נשאר
const e = example(catalog[0].id || catalog[0].key || catalog[0][0] || catalog[0])
const sys = e.meta.systems[0].id
const all = Object.fromEntries(e.meta.systems.map(s => [s.id, 'footnote']))
o.omit = (await docxRoundTrip(e.doc, e.meta, { modes: { ...all, [sys]: 'omit' } })).lines.filter(l =>
  l.includes('ביאורים')
).length
// הכפתור בחלון הייצוא
const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
app.file.exportAs('docx')
await w(300)
;[...document.querySelectorAll('.dlg button')].find(b => b.textContent === 'בדיקה הלוך־חזור')?.click()
await w(2500)
const res = [...document.querySelectorAll('.dlg')].at(-1)
o.button = res?.textContent.includes('בדיקה הלוך־חזור') && !!res.querySelector('[data-export-result="match"]')
document
  .querySelectorAll('.dlg')
  .forEach(d => [...d.querySelectorAll('button')].find(b => /סגירה|ביטול/.test(b.textContent))?.click())
o.errors = app.errors.length
return o
