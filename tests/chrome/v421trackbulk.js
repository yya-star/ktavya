// כלים שמשנים הרבה מקומות בבת אחת, כשמעקב השינויים פועל. בכל כלי: דחייה של הכול מחזירה את החיבור שהיה, קבלה של הכול נותנת
// את מה שהכלי עושה בלי מעקב, והרצה שנייה לא מוצאת את מה שכבר נמחק. מה שאינו נרשם – נאמר בהודעה
const { app } = await import('ky/src/ctx.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { runCommand } = await import('ky/src/commands.js')
const { resolvedDoc } = await import('ky/src/editor/track/resolve.js')
const { services } = await import('ky/src/ctx/services.js')
const { TextSelection } = await import('prosemirror-state')
const { undo } = await import('prosemirror-history')
const { TextTools } = await import('ky/src/ui/styles/texttools.js')
const { consistency, applyEdits } = await import('ky/src/doc/consistency.js')
const B = await import('ky/src/editor/notes/brackets.js')
const C = await import('ky/src/editor/notes/convert.js')
const H = await import('ky/src/editor/hebletters.js')
const w = ms => new Promise(r => setTimeout(r, ms))
await app.file.newDoc('plain')
await w(400)
app.prefs.authorName = 'ראובן'
const v = app.view,
  n = S.nodes,
  sys = app.meta.systems.map(s => s.id)
let id = 0
const P = (...c) =>
  n.paragraph.create(
    { id: 'p' + ++id },
    c.map(x => (typeof x === 'string' ? S.text(x) : x))
  )
const note = (...c) =>
  n.note.create(
    { id: 'n' + ++id, sys: sys[0] },
    c.map(x => (typeof x === 'string' ? S.text(x) : x))
  )
const table = (...rows) =>
  n.table.create(
    null,
    rows.map(r =>
      n.table_row.create(
        null,
        r.map(t => n.table_cell.create(null, P(t)))
      )
    )
  )
const show = node => {
  const look = node.marks.map(m => m.type.name).filter(m => !['ins', 'del', 'anchor'].includes(m))
  const pre = look.length ? look.join(',') + ':' : ''
  if (node.isText) return pre + node.text
  const inner = node.children.map(show).join('')
  if (node.type.name === 'note') return pre + `{${node.attrs.sys}:${inner}}`
  if (node.isTextblock) return inner + (node.type.name === 'heading' ? '#' : '') + (node.attrs.lead ? '*' : '') + ' | '
  return `<${node.type.name}> ${inner}`
}
const plain = doc => doc.children.map(show).join('').trim()
const settings = on => (app.meta.settings.track = on)
const fill = blocks => {
  id = 0
  v.dispatch(v.state.tr.replaceWith(0, v.state.doc.content.size, blocks()).setMeta('trackSettled', true))
  v.dispatch(v.state.tr.setSelection(TextSelection.atStart(v.state.doc)).setMeta('closeHistory$', true))
}
const selectAll = () =>
  v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, 1, v.state.doc.content.size - 1)))
const said = []
const toast = services.toast
services.toast = text => void said.push(String(text))
const MISSED = 'אינה נרשמת'

const out = {}
/** run מריץ את הכלי, ומחזיר כמה מקומות שינה */
async function tool(name, blocks, run) {
  settings(false)
  fill(blocks)
  await run()
  const wanted = plain(v.state.doc)
  fill(blocks)
  const before = plain(v.state.doc)
  settings(true)
  said.length = 0
  const first = await run()
  await w(20)
  const { doc } = v.state,
    row = {}
  if (wanted === before) row.idle = true
  const rejected = plain(resolvedDoc(doc, false)),
    accepted = plain(resolvedDoc(doc, true))
  row.rejected = rejected === before ? 'כמו שהיה' : rejected + ' ≠ ' + before
  row.accepted = accepted === wanted ? 'כמו בלי מעקב' : accepted + ' ≠ ' + wanted
  if (said.some(s => s.includes(MISSED))) row.missed = true
  const second = await run()
  await w(20)
  const again = plain(resolvedDoc(v.state.doc, true))
  row.again = again === accepted ? (second ? `שום שינוי, אבל נספרו ${second}` : 'אין מה לשנות') : again
  // ביטול אחד לכל הרצה ששינתה משהו
  if (!v.state.doc.eq(doc)) undo(v.state, v.dispatch)
  undo(v.state, v.dispatch)
  row.undo = plain(v.state.doc) === before && plain(resolvedDoc(v.state.doc, true)) === before
  settings(false)
  out[name] = Object.fromEntries(Object.entries({ first, ...row }).filter(([, x]) => x !== undefined))
}
const rule =
  (...ids) =>
  () =>
    TextTools.apply(v, ids, {})
await tool('ניקוד', () => [P('שָׁלוֹם עָנָן ', note('גֶּשֶׁם קַל')), table(['רוּחַ', 'בָּרָק'])], rule('nikud'))
await tool('גרשיים ומקף', () => [P('רש"י ותוס\' בית-ענן', note('מהר"ל'))], rule('gershayim', 'maqaf'))
await tool('רווחים', () => [P(' ענן  קשת , גשם ', note('רוח   ברק .'))], rule('spaces', 'edges'))
await tool('פסקאות ריקות', () => [P('ענן'), P(), P(), P(), P('גשם'), P(), P()], rule('emptyparas'))
await tool(
  'הכול יחד',
  () => [P('רַשִׁ"י  ענן-קשת , גשם '), P(), P(), P('סוף')],
  rule('nikud', 'gershayim', 'maqaf', 'spaces', 'edges', 'emptyparas')
)
const fix = part => () => {
  const found = consistency(v.state.doc, app.meta).find(f => f.msg.includes(part))
  if (found?.edits) v.dispatch(applyEdits(v.state.tr, found.edits))
  return found?.edits?.length || 0
}
await tool('בדיקה: גרשיים', () => [P('רש״י רש"י מהר״ל תוס׳', note('ר"ת'))], fix('גרשיים'))
await tool('בדיקה: רווח כפול', () => [P('ענן  קשת   גשם')], fix('רווח כפול'))
await tool('בדיקה: רווח לפני פיסוק', () => [P('ענן ,קשת . גשם')], fix('פיסוק'))
await tool(
  'סוגריים להערות',
  () => [P('ענן (קשת) גשם (רוח ברק). סוף')],
  () => B.bracketsToNotes('round', sys[0])
)
await tool(
  'הערות לסוגריים',
  () => [P('ענן', note('קשת'), ' גשם', note('רוח'), '. סוף')],
  () => B.notesToBrackets('round', sys[0])
)
await tool(
  'סוג אחר להערות',
  () => [P('ענן', note('קשת'), ' גשם', note('רוח'))],
  () => C.changeNoteType(sys[0], sys[1])
)
await tool(
  'גודל סוגריים',
  () => [P('ענן (קשת) גשם')],
  () => B.scaleBrackets(['round'], -10).count
)
await tool(
  'דיבור המתחיל',
  () => [P('ענן קשת. גשם רוח'), P('ברק. שלג')],
  () => void H.autoDibur()
)
/** פקודה עם חלון: הכפתור הראשי */
const command =
  (name, select = selectAll) =>
  async () => {
    select()
    runCommand(name)
    await w(150)
    const ok = [...document.querySelectorAll('.dlg .btn.pri, .dialog .btn.pri, [role=dialog] .btn.pri')].at(-1)
    ok?.click()
    await w(150)
  }
await tool('מיון', () => [P('גשם'), P('ענן'), P('ברק')], command('sort_blocks'))
const list = (...texts) =>
  n.ordered_list.create(
    null,
    texts.map(t => n.list_item.create(null, P(t)))
  )
const inList = () =>
  v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, 4, v.state.doc.child(0).nodeSize - 3)))
await tool('מיון רשימה', () => [list('גשם', 'ענן', 'ברק'), P('סוף')], command('sort_blocks', inList))
await tool('טקסט לטבלה', () => [P('גשם,ענן'), P('ברק,רוח')], command('text_to_table'))
const inCell = () => v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, 4)))
await tool('טבלה לטקסט', () => [table(['גשם', 'ענן'], ['ברק', 'רוח']), P('סוף')], command('table_to_text', inCell))
await tool('מיון טבלה', () => [table(['גשם', 'ענן'], ['ברק', 'רוח']), P('סוף')], command('sort_blocks', inCell))
services.toast = toast
return out
