// נתונים לפי פרק בחלון ספירת המילים: כל כותרת עם המילים, התווים והביאורים שלה, וסכום הפרקים שווה לספירת כל החיבור.
// נבדקים: טקסט שלפני הכותרת הראשונה, טבלה, ביאור בתוך ביאור, ביאור בכותרת, מחיקה במעקב, וחיבור בלי כותרות
const { app } = await import('ky/src/ctx.js')
const { runCommand } = await import('ky/src/commands.js')
const { schema } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const T = await import('ky/src/doc/textcount.js')
const wait = ms => new Promise(r => setTimeout(r, ms))
const N = schema.nodes
const kids = parts => parts.map(p => (typeof p === 'string' ? schema.text(p) : p))
const P = (...parts) => N.paragraph.create({ id: newId() }, kids(parts))
const H = (level, ...parts) => N.heading.create({ id: newId(), level, numbered: false }, kids(parts))
const note = (sys, ...parts) => N.note.create({ id: newId('n'), sys }, kids(parts))
const gone = text => schema.text(text, [schema.marks.del.create({ id: 'd1', by: 'בודק' })])

await app.file.newDoc('plain')
await wait(500)
const v = app.view
const fill = async blocks => {
  v.dispatch(v.state.tr.replaceWith(0, v.state.doc.content.size, blocks))
  await wait(300)
}
const [s1, s2] = app.meta.systems.map(s => s.id)
const out = { api: typeof T.countChapters }
if (!T.countChapters) return out

const same = (a, b) => ['words', 'chars', 'bare', 'paras', 'notes'].every(k => a[k] === b[k])
/** סכום הפרקים מול הספירה הקיימת: הגוף, וכל מערכת בנפרד */
const adds = (doc, level) => {
  const all = T.countDoc(doc),
    parts = T.countChapters(doc, level).map(c => c.count),
    zero = () => ({ words: 0, chars: 0, bare: 0, paras: 0, notes: 0 }),
    sum = list => list.reduce((a, t) => (Object.keys(a).forEach(k => (a[k] += t[k])), a), zero())
  return (
    same(sum(parts.map(p => p.body)), all.body) &&
    [...all.systems].every(([id, t]) => same(sum(parts.map(p => p.systems.get(id) || zero())), t))
  )
}
const brief = level =>
  T.countChapters(v.state.doc, level).map(({ heading, count }) => [
    heading?.node.textContent ?? null,
    count.body.words,
    T.total(count).words,
    T.total(count).notes
  ])

await fill([
  P('שלוש מילים כאן'),
  H(1, 'שער ראשון', note(s1, 'על הכותרת')),
  P('אבן', note(s1, 'חוץ ', note(s2, 'פנים שתיים')), ' נייר ענן'),
  H(2, 'סעיף'),
  P('עץ ', gone('נמחק לגמרי '), 'שולחן', note(s2, 'כיסא')),
  N.table.create(null, [
    N.table_row.create(null, [N.table_cell.create(null, P('תא')), N.table_cell.create(null, P('תא שני'))])
  ]),
  H(1, 'שער שני'),
  H(2, 'סעיף אחר'),
  P('סוף')
])
out.level1 = brief(1)
out.level2 = brief(2)
out.sums = [1, 2, 3, 4].map(level => adds(v.state.doc, level))
const before = v.state.doc

// ---------- החלון ----------
const dlg = () => [...document.querySelectorAll('.dlg')].at(-1)
const box = () => dlg()?.querySelector('.wc-chapters')
const rows = () => [...box().querySelectorAll('tr')].map(r => [...r.children].map(c => c.textContent))
const open = async () => {
  runCommand('word_count')
  await wait(200)
}
const close = async () => {
  document.querySelector('.dlg .dlg-x')?.click()
  await wait(80)
}
await open()
out.shown = !!box()
if (box()) {
  out.closedAtFirst = !box().open
  box().open = true
  out.rows = rows()
  const level = box().querySelector('select')
  out.levels = [...level.options].map(o => o.textContent)
  level.value = '2'
  level.dispatchEvent(new Event('change'))
  out.rowsDeep = rows()
  const include = dlg().querySelector('.wc-notes input[type=checkbox]')
  const total = () => dlg().querySelector('.wc-tbl').rows[2].cells[1].textContent
  out.totalSame = rows().at(-1)[1] === total()
  include.click()
  out.bodyOnly = rows().map(r => r[1])
  out.bodySame = rows().at(-1)[1] === total()
  include.click()
}
await close()
out.untouched = v.state.doc === before

// רק כותרת אחת ברמה העליונה: הפירוט נפתח ברמה שיש בה כמה פרקים
await fill([H(1, 'שם'), H(2, 'אחד'), P('אבן'), H(2, 'שניים'), P('עץ')])
await open()
out.oneTop = box()?.querySelector('select').value
await close()

// בלי כותרות: אין פירוט לפי פרק
await fill([P('רק פסקה אחת')])
out.noHeadings = T.countChapters(v.state.doc, 1).length
await open()
out.hiddenWithout = !box()
await close()
return out
