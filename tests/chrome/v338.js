// תווי בקרה (ביקורת הקוד, סעיף 13) – תו אחד שאסור ב־XML (מעבר עמוד \f מ־PDF, \v, \x01, surrogate בודד) שבר את קובץ ה־Word.
// 1. מסמך שכבר יש בו תווים כאלה (קובץ ישן) – הייצוא ל־DOCX נקי, כל חלקי ה־XML תקינים, והמילים משני צדי \f נשארות מופרדות ברווח.
// 2. הדבקה (טקסט פשוט ו־HTML) – התווים לא נכנסים למסמך.
const { app } = await import('ky/src/ctx.js')
const S = (await import('ky/src/doc/schema.js')).schema
const { exportDOCX } = await import('ky/src/io/export.js')
const { zipParts } = await import('ky/src/io/docx/parts.js')
const { cleanXmlText } = await import('ky/src/io/export/xmlesc.js')
const w = ms => new Promise(r => setTimeout(r, ms)),
  v = app.view,
  o = {}
const BAD = /[\x00-\x08\x0B\x0C\x0E-\x1F￾￿]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/
const dirty = 'סוף עמוד\fתחילת עמוד א\u0001ב\vג \uD800 😀 סוף'
const note = S.nodes.note.create({ id: 'nC', sys: app.meta.systems[0].id }, S.text('ביאור\fעם\u0002תו'))
const para = S.nodes.paragraph.create({ id: 'bC' }, [S.text(dirty), note])
v.dispatch(
  v.state.tr.replaceWith(
    0,
    v.state.doc.content.size,
    S.nodes.doc.create(null, [S.nodes.heading.create({ level: 1, id: 'hC' }, S.text('כותרת\u0003')), para]).content
  )
)
app.meta.title = 'חיבור\u0007בדיקה'
await w(300)
o.docHasBad = BAD.test(v.state.doc.textContent)
const { blob } = exportDOCX(v.state.doc, app.meta, {})
const rd = zipParts(await blob.arrayBuffer()),
  names = rd.names()
const bad = []
let body = ''
for (const n of names) {
  if (!/\.(xml|rels)$/.test(n)) continue
  const x = new TextDecoder().decode(await rd(n, true))
  if (new DOMParser().parseFromString(x, 'application/xml').querySelector('parsererror')) bad.push(n)
  if (BAD.test(x)) bad.push(n + ':char')
  if (n === 'word/document.xml') body = [...x.matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/g)].map(m => m[1]).join('')
}
o.xmlBad = bad
o.parts = names.filter(n => /\.(xml|rels)$/.test(n)).length
o.separated = body.includes('סוף עמוד תחילת עמוד') && body.includes('אב') && body.includes('ג') && body.includes('😀')
o.clean = cleanXmlText('א\fב  ג\v\vד\u0000ה\uDC00ו')
// הדבקה: טקסט פשוט (כמו מ־PDF) ו־HTML
v.dispatch(
  v.state.tr.replaceWith(
    0,
    v.state.doc.content.size,
    S.nodes.doc.create(null, [S.nodes.paragraph.create({ id: 'bP' })]).content
  )
)
v.focus()
v.dispatch(v.state.tr.setSelection(app.TextSelection ? app.TextSelection.create(v.state.doc, 1) : v.state.selection))
v.pasteText('שורה\fאחת\u0001\nשורה\vשתיים')
o.pasteText = v.state.doc.textContent
o.pasteTextBad = BAD.test(v.state.doc.textContent)
v.pasteHTML('<p>html\fעם\u0002תווים</p>')
o.pasteHtmlBad = BAD.test(v.state.doc.textContent)
o.pasteHtml = v.state.doc.textContent.includes('html עםתווים')
return o
