// קבצים שנשמרו בכל הגרסאות הקודמות (1.0–2.4) נפתחים: אותו טקסט, אותם ביאורים, בלי אזהרות ובלי שגיאות, ומעומדים לעמודים.
// הקבצים נוצרו ב־compat-make.js בכל גרסה ונשמרו ב־tests/fixtures/compat/<גרסה>.json
const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const F = await import('ky/src/io/fileops.js')
const S = await import('ky/src/io/storage.js')
const { layoutDocument } = await import('ky/src/layout/layout.js')
const out = {}
for (const [ver, files] of Object.entries(window.COMPAT || {})) {
  const r = {}
  for (const [k, f] of Object.entries(files)) {
    try {
      const p = S.parseFile(f.json)
      let notes = 0
      p.doc.descendants(n => {
        if (n.type.name === 'note') notes++
      })
      const ok = p.doc.textContent.length === f.text && notes === f.notes && p.doc.childCount === f.blocks
      r[k] = ok
        ? p.warnings.length
          ? 'warn:' + p.warnings.join('|')
          : 'ok'
        : `diff text ${p.doc.textContent.length}/${f.text} notes ${notes}/${f.notes} blocks ${p.doc.childCount}/${f.blocks}`
    } catch (e) {
      r[k] = 'ERR ' + e.message
    }
  }
  // פתיחה אמיתית בלשונית ועימוד של דוגמה אחת מכל גרסה
  try {
    const k = Object.keys(files).includes('gemara') ? 'gemara' : Object.keys(files)[0]
    const j = JSON.parse(files[k].json)
    j.docId = 'compat_' + ver + '_' + k
    await F.openText(JSON.stringify(j), k + '.ktav')
    await w(200)
    app.ui.setView('pages')
    await w(2500)
    r._pages = document.querySelectorAll('.pages-wrap article.page').length > 0
    app.ui.setView('write')
  } catch (e) {
    r._pages = 'ERR ' + e.message
  }
  out[ver] = r
}
return out
