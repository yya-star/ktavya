// המרה של מסמך Word לחיבור רושם: התוצאה כולה, כדי שהוצאת ההמרה לפונקציה משותפת (word/wordlayout/convert.js) לא תשנה אותה.
// המזהים אקראיים, ולכן מוחלפים במספר לפי סדר ההופעה
const { slimJSON } = await import('ky/src/doc/lateattrs.js')
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')
const wait = ms => new Promise(r => setTimeout(r, ms))
const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0))
const hash = async text =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))]
    .slice(0, 8)
    .map(b => b.toString(16).padStart(2, '0'))
    .join('-')
const out = {}
for (const name of ['wordstyles.docx', 'notes4.docx', 'vision-sections.docx', 'cols2.docx']) {
  await F.openFile(new File([b64(window.FIXW[name])], name))
  await wait(400)
  await F.convertWord()
  await wait(200)
  const ids = new Map(),
    types = {}
  app.view.state.doc.descendants(n => {
    if (n.attrs.id) ids.set(n.attrs.id, 'id' + ids.size)
    types[n.type.name] = (types[n.type.name] || 0) + 1
  })
  const tidy = text => text.replace(/"((?:[^"\\]|\\.)*)"/g, (all, v) => (ids.has(v) ? `"${ids.get(v)}"` : all))
  const { created, ...meta } = app.meta
  out[name] = {
    word: !!app.meta.word,
    dirty: app.tab.dirty,
    types,
    doc: await hash(tidy(JSON.stringify(slimJSON(app.view.state.doc.toJSON())))),
    meta: await hash(tidy(JSON.stringify(meta)))
  }
}
return out
