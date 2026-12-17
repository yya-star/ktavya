// בגרסה ישנה – שומר את כל הדוגמאות כקובצי ‎.ktav כפי שהגרסה ההיא כותבת
const { example, catalog } = await import('ky/src/doc/examples.js')
const F = await import('ky/src/io/fileops.js')
const S = await import('ky/src/io/storage.js')
const out = {}
for (const c of catalog) {
  const k = c.id || c.key || c[0] || c
  const e = example(k)
  if (!e) continue
  const t = F.makeTab(e.doc, e.meta)
  const json = JSON.stringify(S.serializeTab(t, t.state))
  let notes = 0
  e.doc.descendants(n => {
    if (n.type.name === 'note') notes++
  })
  out[k] = { json, text: e.doc.textContent.length, notes, blocks: e.doc.childCount }
}
return out
