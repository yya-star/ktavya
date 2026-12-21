// רושם – ניסוי Word: "מצב Word מלא" (prefs.wordFull, ניסיוני וכבוי). כשדלוק – קובץ Word של רושם נפתח במצב Word, עם
// סדרות הביאורים והרמזים של רושם; שמירה אחרי עריכה שומרת את ההגדרות הנסתרות ואת הרמזים של הפסקאות שלא נערכו.
const { app } = await import('ky/src/ctx.js')
const { exportDOCX } = await import('ky/src/io/export.js')
const { readDocx } = await import('ky/src/io/docx.js')
const { docxModes } = await import('ky/src/io/fileops/nativedocx.js')
const { openFile } = await import('ky/src/io/fileops/open.js')
const { writeWordDocx } = await import('ky/src/word/wordmode.js')
const { example } = await import('ky/src/doc/examples.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const e = example('writing')
const bytes = new Uint8Array(await exportDOCX(e.doc, e.meta, { modes: docxModes(e.meta) }).blob.arrayBuffer())
const sum = doc => {
  const notes = {}
  let hinted = 0,
    center = 0,
    i2 = 0
  doc.descendants(n => {
    if (n.type.name === 'note') notes[n.attrs.sys] = (notes[n.attrs.sys] || 0) + 1
    if (n.type.name === 'paragraph' && n.attrs.indent2 && n.attrs.lastCenter) hinted++
    if (n.attrs?.lastCenter) center++
    if (n.attrs?.indent2) i2++
    return n.type.name !== 'note'
  })
  return { notes, hinted, center, i2 }
}
const o = { pref: app.prefs.wordFull }
app.prefs.wordFull = true
const tab = await openFile(new File([bytes], 'א.docx'))
await w(500)
o.wordMode = !!tab?.meta.word
o.opened = sum(tab.state.doc)
// עריכה בפסקה אחת ושמירה במצב Word
app.view.dispatch(app.view.state.tr.insertText('נוסף ', 20))
await w(100)
const out = await writeWordDocx(app.view.state.doc, app.meta, app.tab.wordPkg)
const back = await readDocx(out.bytes.buffer)
o.ktMeta = !!back.ktMeta
o.back = sum(back.doc)
o.kept = out.report.kept
app.prefs.wordFull = false
return o
