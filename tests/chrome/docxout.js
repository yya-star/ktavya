// ייצוא Word של כל 9 הדוגמאות ושל מסמך עם כל סוגי התוכן; הקבצים נבדקים אחר כך מחוץ לדפדפן
// (python-docx קורא את ה־XML, ו־LibreOffice פותח וממיר לטקסט) – ראו docxcheck.py
const { exportDOCX } = await import('ky/src/io/export.js')
const { example, catalog } = await import('ky/src/doc/examples.js')
const toB64 = async blob => {
  const buf = new Uint8Array(await blob.arrayBuffer())
  let s = ''
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000))
  return btoa(s)
}
const files = {},
  probe = {}
for (const c of catalog) {
  const k = c.id || c.key || c[0] || c
  const e = example(k)
  if (!e) continue
  const { blob } = exportDOCX(e.doc, e.meta, {})
  files[k + '.docx'] = await toB64(blob)
  // מילים לבדיקה: המילה הראשונה בכל אחת מ־3 הפסקאות הארוכות הראשונות
  const w = []
  e.doc.descendants(n => {
    if (n.isTextblock && n.textContent.length > 30 && w.length < 3) {
      w.push(n.textContent.trim().split(/\s+/)[0])
      return false
    }
  })
  probe[k + '.docx'] = w
}
return { files, probe, n: Object.keys(files).length }
