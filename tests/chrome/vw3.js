// רושם – ניסוי Word: docx כקובץ החיבור. כל דוגמה נשמרת ל־Word (כל סדרות ההערות כהערות שוליים או סיום, עם סימן
// מותאם) ונקראת חזרה; החיבור צריך לחזור זהה (חוץ ממזהים): עיצוב לפי הסגנון, דיבור המתחיל, עיטור כותרת, טורי הגוף.
const { exportDOCX } = await import('ky/src/io/export.js')
const { readDocx } = await import('ky/src/io/docx.js')
const { example, catalog } = await import('ky/src/doc/examples.js')
// מזהים חדשים בכל קריאה; ערך ריק שווה לערך שלא נקבע
const strip = x => {
  if (Array.isArray(x)) return x.map(strip)
  if (x && typeof x === 'object') {
    const o = {}
    for (const k of Object.keys(x).sort()) {
      if (k === 'id' || k === 'wkey') continue
      const v = strip(x[k])
      if (v === null || v === undefined || v === false || v === '' || v === 0) continue
      o[k] = v
    }
    return o
  }
  return x
}
const notesIn = doc => {
  let n = 0
  doc.descendants(x => {
    if (x.type.name === 'note') n++
    return true
  })
  return n
}
const out = {}
for (const c of catalog) {
  const k = c.id || c.key || c[0] || c
  const e = example(k)
  if (!e) continue
  const modes = {}
  for (const s of e.meta.systems) modes[s.id] = s.role === 'end' ? 'endnote' : 'footnote'
  try {
    const { blob } = exportDOCX(e.doc, e.meta, { modes })
    const r = await readDocx(await blob.arrayBuffer())
    const a = strip(e.doc.toJSON()),
      b = strip(r.doc.toJSON())
    const diff = []
    if (a.content.length !== b.content.length) diff.push('blocks ' + a.content.length + '→' + b.content.length)
    else
      a.content.forEach((x, i) => {
        const y = b.content[i]
        if (JSON.stringify(x) === JSON.stringify(y)) return
        const keys = new Set([...Object.keys(x.attrs || {}), ...Object.keys(y.attrs || {})])
        const attrs = [...keys].filter(q => JSON.stringify((x.attrs || {})[q]) !== JSON.stringify((y.attrs || {})[q]))
        diff.push(
          i +
            ' ' +
            x.type +
            '>' +
            y.type +
            ' [' +
            attrs.join(',') +
            ']' +
            (JSON.stringify(x.content) !== JSON.stringify(y.content) ? ' +content' : '')
        )
      })
    out[k] = { notes: notesIn(e.doc) + '/' + notesIn(r.doc), diff: diff.slice(0, 5) }
  } catch (err) {
    out[k] = { error: String(err) }
  }
}
return out
