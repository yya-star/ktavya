// רושם – ניסוי Word: במצב Word מלא, העיצוב שבא מסגנון הגוף של רושם (דיבור המתחיל, הזחת שורה שנייה, שורה אחרונה
// במרכז) חוזר מההגדרות הנסתרות – גם בפסקאות שאין להן רמז משלהן.
const { app } = await import('ky/src/ctx.js')
const M = await import('ky/src/doc/model.js')
const { exportDOCX } = await import('ky/src/io/export.js')
const { docxModes } = await import('ky/src/io/fileops/nativedocx.js')
const { openFile } = await import('ky/src/io/fileops/open.js')
const { leadOf, styleOf } = await import('ky/src/editor/plugins.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const meta = M.newDocMeta('סגנון')
const body = meta.styles.para[meta.settings.defaultStyle || 'body']
Object.assign(body, { lead: 2, indent2: true, lastCenter: true })
const doc = S.nodes.doc.create(null, [
  S.nodes.paragraph.create({ id: 'p1' }, S.text('פסקה ראשונה עם כמה מילים לבדיקה של הסגנון.')),
  S.nodes.paragraph.create({ id: 'p2' }, S.text('פסקה שנייה עם עוד מילים.'))
])
const bytes = new Uint8Array(await exportDOCX(doc, meta, { modes: docxModes(meta) }).blob.arrayBuffer())
app.prefs.wordFull = true
const tab = await openFile(new File([bytes], 'ס.docx'))
await w(400)
const p = tab.state.doc.firstChild
const st = styleOf(tab.meta, p)
app.prefs.wordFull = false
return {
  wordMode: !!tab.meta.word,
  lead: leadOf(tab.meta, p).n,
  indent2: !!st?.indent2,
  lastCenter: !!st?.lastCenter
}
