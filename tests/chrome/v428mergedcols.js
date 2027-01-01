// טבלה שבשורה הראשונה שלה יש תא ממוזג: רוחב העמודות הוא מה שכתוב במסמך – בכתיבה, בשני מנועי העימוד, בהמשך הטבלה
// בעמוד הבא ובייצוא ל־HTML – וגם אחרי עריכה, פיצול התא וביטול
const { app } = await import('ky/src/ctx.js')
const M = await import('ky/src/doc/model.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const PL = await import('ky/src/ui/pages/printlayout.js')
const { layoutDocument } = await import('ky/src/layout/layout.js')
const { layoutDocument: previousEngine } = await import('ky/src/layout/engine/api.js')
const { exportHTML } = await import('ky/src/io/export.js')
const { runCommand } = await import('ky/src/commands.js')
const { TextSelection } = await import('prosemirror-state')
const o = {}
const div = css => {
  const e = document.createElement('div')
  e.style.cssText = css
  document.body.append(e)
  return e
}
const host = div('position:absolute;left:-30000px;top:0'),
  out = div('position:absolute;left:0;top:0')
const cell = (t, colwidth, colspan = 1) =>
  S.nodes.table_cell.create({ colwidth, colspan }, S.nodes.paragraph.create(null, S.text(t)))
const row = (...cells) => S.nodes.table_row.create(null, cells)
// שורה ראשונה: תא על שתי עמודות, ותא אחד. whole – בכל השורות תאים ממוזגים, ואין שורה שמראה את כל העמודות
const table = (fit, count, whole = false) =>
  S.nodes.table.create({ fit }, [
    row(cell('כותרת', [60, 300], 2), cell('צד', [120])),
    ...Array.from({ length: count }, (_, i) =>
      whole && i % 2
        ? row(cell('א', [60]), cell('ב', [300, 120], 2))
        : whole
          ? row(cell('כותרת', [60, 300], 2), cell('צד', [120]))
          : row(cell('א', [60]), cell('ב', [300]), cell('ג', [120]))
    )
  ])
const docOf = t => S.nodes.doc.create(null, [t, S.nodes.paragraph.create()])
// הרוחב של התאים בכל סוג של שורה, בעשרות פיקסלים
const sizes = t => [
  ...new Set([...t.rows].map(r => [...r.cells].map(c => Math.round(c.getBoundingClientRect().width / 10)).join(' ')))
]
const meta = M.newDocMeta('טבלה')
PL.applyNewDocLayout(meta)
for (const [name, doc] of [
  ['fixed', docOf(table(null, 60))],
  ['window', docOf(table('window', 3))],
  ['contents', docOf(table('contents', 3))],
  ['merged', docOf(table(null, 60, true))]
]) {
  for (const [engine, run] of [
    ['lines', layoutDocument],
    ['previous', previousEngine]
  ]) {
    await run(doc, meta, host, out, {})
    const shown = [...out.querySelectorAll('table')]
    o[name + ' ' + engine] = shown.map(sizes)
  }
}
out.replaceChildren()

const v = app.view,
  now = () => sizes(v.dom.querySelector('table'))
v.dispatch(v.state.tr.replaceWith(0, v.state.doc.content.size, docOf(table(null, 3)).content))
await settle(300)
o.writing = now()
v.dispatch(v.state.tr.insertText('עוד ', 4))
o.typed = [now(), v.state.doc.textBetween(0, 20, '|')]
v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, 5)))
await settle(700) // ביטול לחוד לפיצול
runCommand('table_split')
;[...document.querySelectorAll('.dlg')].at(-1).querySelector('.btn.pri').click()
await settle(300)
o.split = [now(), v.dom.querySelectorAll('colgroup').length]
runCommand('undo')
await settle(300)
o.undone = [now(), v.dom.querySelectorAll('colgroup').length]
const page = div('position:absolute;left:0;top:0;width:640px')
page.innerHTML = /<table[\s\S]*<\/table>/.exec(exportHTML(v.state.doc, app.meta))[0]
o.html = [...page.querySelectorAll('col')].map(c => c.style.width)
o.errors = app.errors.length
return o
