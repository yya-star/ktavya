// עיצוב הדיבור המתחיל לפי סגנון הפסקה: הדגשה, גופן וגודל – בחלון הסגנון, בעורך ובייצוא ל־Word
const { app } = await import('ky/src/ctx.js')
const { makeTab, addTab } = await import('ky/src/io/fileops.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { schema } = await import('ky/src/doc/schema.js')
const { editStyleCard } = await import('ky/src/ui/styles/stylecard.js')
const { exportDOCX } = await import('ky/src/io/export.js')
const { zipParts } = await import('ky/src/io/docx/parts.js')
const w = ms => new Promise(r => setTimeout(r, ms))
addTab(
  makeTab(
    schema.nodes.doc.create(null, [
      schema.nodes.paragraph.create({ id: 'a' }, schema.text('אמר רבי יוחנן בשם רבי שמעון'))
    ]),
    newDocMeta('דיבור')
  )
)
await w(300)
const st = app.meta.styles.para.body
editStyleCard({ kind: 'para', id: 'body', st, name: 'גוף' })
await w(100)
const dlg = [...document.querySelectorAll('.dlg')].pop()
const q = s => dlg.querySelector(s)
const set = (s, v) => {
  const e = q(s)
  e.value = v
  e.dispatchEvent(new Event('change', { bubbles: true }))
}
const r = { hiddenBefore: q('.lead-look').hidden }
set('select[aria-label="דיבור המתחיל"]', '2')
r.hiddenAfter = q('.lead-look').hidden
set('select[aria-label="הדגשת הדיבור המתחיל"]', '0')
set('select[aria-label="גופן הדיבור המתחיל"]', 'Noto Rashi Hebrew')
set('input[aria-label="גודל הדיבור המתחיל (%)"]', '90')
;[...dlg.querySelectorAll('.dlg-foot .btn')].find(b => b.textContent.startsWith('עדכון הסגנון')).click()
await w(300)
r.saved = { lead: st.lead, leadFmt: st.leadFmt }
const span = document.querySelector('.ProseMirror .lead')
r.editor = span ? { text: span.textContent, style: span.getAttribute('style') } : null
const { blob } = exportDOCX(app.view.state.doc, app.meta, {})
const xml = new XMLSerializer().serializeToString(await zipParts(await blob.arrayBuffer())('word/document.xml'))
const first = (xml.match(/<w:r>.*?<\/w:r>/) || [''])[0]
r.word = {
  bold: /<w:b\/>/.test(first),
  rashi: /w:cs="[^"]*Rashi/.test(first),
  size: (first.match(/w:sz w:val="(\d+)"/) || [])[1]
}
return r
