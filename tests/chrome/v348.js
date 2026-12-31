// ייצוא ל־Word: ביאור בתוך ביאור (Word לא מאפשר הערה בתוך הערה) – נכתב בסוגריים, והטקסט של כל הרמות נמצא בקובץ; חלון הייצוא מזהיר;
// הבדיקה הלוך־חזור משווה את טקסט הביאורים; בדיקה לפני הדפסה בפריסת הדפסה אומרת מה לא נבדק; ושני מאזינים חד־פעמיים (app.once) לאותו אירוע מקבלים אותו
const { schema: S } = await import('ky/src/doc/schema.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { newId } = await import('ky/src/util.js')
const { exportDOCX } = await import('ky/src/io/export.js')
const { readDocx } = await import('ky/src/io/docx/read.js')
const meta = newDocMeta('ניסוי')
const [A, B, C] = meta.systems.map(s => s.id)
const note = (sys, text, inner) => S.nodes.note.create({ id: newId(), sys }, [S.text(text), ...(inner ? [inner] : [])])
const doc = S.nodes.doc.create(null, [
  S.nodes.paragraph.create({ id: newId() }, [
    S.text('גוף '),
    note(A, 'חיצוני', note(B, 'פנימי', note(C, 'פנימי־פנימי')))
  ])
])
const o = {}
for (const [name, modes] of Object.entries({
  endInFoot: { [A]: 'endnote', [B]: 'footnote', [C]: 'endnote' },
  footInEnd: { [A]: 'footnote', [B]: 'endnote', [C]: 'footnote' },
  sameKind: { [A]: 'footnote', [B]: 'footnote', [C]: 'footnote' }
})) {
  const { blob } = exportDOCX(doc, meta, { modes })
  const r = await readDocx(await blob.arrayBuffer())
  const t = r.doc.textContent
  o[name] = ['חיצוני', 'פנימי', 'פנימי־פנימי'].every(x => t.includes(x))
}
const { docxRisks } = await import('ky/src/io/export/docxwarn.js')
o.warns = docxRisks(doc, meta, { [A]: 'footnote', [B]: 'footnote', [C]: 'endnote' }).some(t =>
  t.includes('אין הערה בתוך הערה')
)
// "בדיקה הלוך־חזור" משווה גם את טקסט הביאורים (כולל המקוננים, בסוגריים כמו בייצוא)
const { docxRoundTrip, docSummary } = await import('ky/src/io/export/roundtrip.js')
const all = Object.fromEntries(meta.systems.map(s => [s.id, 'footnote']))
o.roundTripNested = (await docxRoundTrip(doc, meta, { modes: all })).ok
const other = S.nodes.doc.create(null, [
  S.nodes.paragraph.create({ id: newId() }, [S.text('גוף '), note(A, 'חיצוני אחר', note(B, 'פנימי'))])
])
o.noteTextCompared = JSON.stringify(docSummary(doc, all)) !== JSON.stringify(docSummary(other, all))
// app.once: שני מאזינים חד־פעמיים לאותו אירוע – שניהם מקבלים את הערך
const { app } = await import('ky/src/ctx.js')
const two = Promise.all([app.once('v348-test', 2000), app.once('v348-test', 2000)])
app.emit('v348-test', 45)
o.onceBoth = JSON.stringify(await two) === '[45,45]'
// בדיקה לפני הדפסה בפריסת הדפסה: אומרת אילו בדיקות לא רצו
const F = await import('ky/src/io/fileops.js')
const { example } = await import('ky/src/doc/examples.js')
const { collect } = await import('ky/src/ui/pages/preflight.js')
const e = example('writing')
e.meta.settings.printLayout = true
F.addTab(F.makeTab(e.doc, e.meta))
await new Promise(r => setTimeout(r, 800))
o.preflightSaysSkipped = (await collect()).some(
  i => i.sev === 'info' && /בפריסת הדפסה לא נבדקו/.test(i.msg || i.text || '')
)
return o
