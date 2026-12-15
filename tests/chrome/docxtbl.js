// ייבוא Word עם טבלאות (באג widthOf ב־2.1–2.3: כל טבלה עצרה את הייבוא לפני התצוגה המקדימה).
// טבלה רגילה (עם שורת כותרת) וטבלה עם תא ממוזג לרוחב (gridSpan) → docx → פתיחה דרך openFile → תצוגה מקדימה → "המרה לעותק כתביא" → העורך.
const { app } = await import('ky/src/ctx.js')
const { exportDOCX } = await import('ky/src/io/export.js')
const { readDocx } = await import('ky/src/io/docx.js')
const F = await import('ky/src/io/fileops.js')
const { example } = await import('ky/src/doc/examples.js')
const { schema } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const wait = ms => new Promise(r => setTimeout(r, ms))
const N = schema.nodes
const P = t => N.paragraph.create({ id: newId() }, schema.text(t))
const cell = (t, h, span) => N[h ? 'table_header' : 'table_cell'].create(span ? { colspan: span } : null, P(t))
const row = cs => N.table_row.create(null, cs)
const plain = N.table.create(null, [
  row([cell('שם', 1), cell('ערך', 1)]),
  row([cell('א1'), cell('ב1')]),
  row([cell('א2'), cell('ב2')])
])
const merged = N.table.create(null, [
  row([cell('כותרת ממוזגת', 0, 2), cell('ג0')]),
  row([cell('א1'), cell('ב1'), cell('ג1')]),
  row([cell('א2'), cell('ב2 וג2', 0, 2)])
])
const doc = N.doc.create(null, [P('לפני הטבלאות'), plain, P('בין הטבלאות'), merged, P('אחרי הטבלאות')])
const { blob } = exportDOCX(doc, example('writing').meta, {})
const dump = d => {
  const t = []
  d.descendants(n => {
    if (n.type.name === 'table') {
      t.push(
        n.content.content.map(r =>
          r.content.content.map(
            c =>
              (c.type.name === 'table_header' ? 'H:' : '') +
              c.textContent +
              (c.attrs.colspan > 1 ? '*' + c.attrs.colspan : '')
          )
        )
      )
      return false
    }
    return true
  })
  return t
}
const out = {}
try {
  const r = await readDocx(await blob.arrayBuffer())
  out.read = { tables: r.counts.tables, warnings: r.warnings, grid: dump(r.doc) }
} catch (e) {
  out.read = 'ERR ' + e.message
}
// דרך הממשק: תצוגה מקדימה ואז המרה
const before = app.tabs.length
await F.openFile(new File([blob], 'טבלאות.docx'))
await wait(300)
const pv = document.querySelector('dialog.docx-preview')
const err = [...document.querySelectorAll('dialog')].find(d => /לא ניתן לפתוח/.test(d.textContent))
out.errorDialog = err ? err.textContent.slice(0, 120) : null
out.preview = pv
  ? {
      stats: pv.querySelector('.hint')?.textContent,
      tables: [...pv.querySelectorAll('.docx-preview-paper table')].map(t =>
        [...t.querySelectorAll('tr')].map(r =>
          [...r.children].map(c => c.textContent + (c.colSpan > 1 ? '*' + c.colSpan : ''))
        )
      )
    }
  : null
if (pv) {
  ;[...pv.querySelectorAll('button')].find(b => /המרה/.test(b.textContent)).click()
  await wait(500)
}
out.newTab = app.tabs.length - before
out.editor = dump(app.view.state.doc)
out.editorDom = [...app.view.dom.querySelectorAll('table')].map(t =>
  [...t.querySelectorAll('tr')].map(r =>
    [...r.children].map(c => c.textContent + (c.colSpan > 1 ? '*' + c.colSpan : ''))
  )
)
const want = JSON.stringify(dump(doc))
out.ok =
  JSON.stringify(out.read.grid) === want &&
  JSON.stringify(out.editor) === want &&
  !out.errorDialog &&
  out.newTab === 1 &&
  out.preview?.tables.length === 2
for (const d of document.querySelectorAll('dialog')) d.close()
return out
