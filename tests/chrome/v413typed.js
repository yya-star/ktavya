// סימנים ורשימה שהוקלדו ביד הופכים להערות: בסוגריים, בכתב עילי וברשימה במספור אוטומטי; מה שלא הותאם מוצג ונשאר,
// שום מילה לא אובדת, וביטול אחד מחזיר הכול
const { app } = await import('ky/src/ctx.js')
const { docState } = await import('ky/src/ctx/doc.js')
const { schema } = await import('ky/src/doc/schema.js')
const { runCommand } = await import('ky/src/commands.js')
const { typedNotes, typedToNotes } = await import('ky/src/editor/notes/typed.js')
const { undo } = await import('prosemirror-history')
const { newId } = await import('ky/src/util.js')
const wait = (ms = 250) => new Promise(r => setTimeout(r, ms))
const N = schema.nodes,
  T = (t, ...marks) =>
    schema.text(
      t,
      marks.map(m => schema.marks[m].create())
    )
const p = (...c) =>
  N.paragraph.create(
    { id: newId(), kind: 'decimal' },
    c.map(x => (typeof x === 'string' ? T(x) : x))
  )
const o = {}
await app.file.newDoc('plain')
await wait(400)
const set = (...nodes) => {
  const { state, dispatch } = docState.view
  docState.view.dispatch(state.tr.replaceWith(0, state.doc.content.size, nodes).setMeta('addToHistory', false))
}
const show = () => {
  const out = []
  const line = n => {
    let s = ''
    n.forEach(c => {
      if (c.isText) s += c.marks.some(m => m.type.name === 'bold') ? '*' + c.text + '*' : c.text
      else if (c.type === N.note) s += '{' + line(c) + '}'
      else s += '/'
    })
    return s
  }
  docState.view.state.doc.descendants((n, _, parent) => {
    if (!n.isTextblock) return true
    out.push((parent.type === N.list_item ? '- ' : '') + line(n))
    return false
  })
  return out
}
const same = was => JSON.stringify(docState.view.state.doc.toJSON()) === was
const now = () => JSON.stringify(docState.view.state.doc.toJSON())
const words = () =>
  show()
    .join(' ')
    .match(/[א-ת]{2,}/g)
    .sort()
    .join(' ')
const foot = docState.meta.systems.find(s => s.role === 'foot').id
const all = (sys = foot) => {
  const found = typedNotes()
  return found && typedToNotes(found, found.pairs, sys)
}

// בסוגריים, עם הערה שכבר יש בטקסט לפני הסימן, עיצוב, המשך בפסקה שנייה, סימן והערה בלי בן זוג
set(
  p('ענף', N.note.create({ id: 'n1', sys: foot }, T('ישנה')), ' ירוק (א), ועלה (ב) נופל'),
  p('שולחן (ד) גבוה (ה)'),
  p(T('(א) '), T('אחת', 'bold'), T(' ראשונה')),
  p('המשך אחת'),
  p('(ב) שתיים'),
  p('(ג) בלי סימן'),
  p('(ד) ארבע'),
  p('סוף החיבור')
)
let was = now(),
  kept = words()
runCommand('typed_to_notes')
await wait(400)
const dlg = document.querySelector('.typed-dlg')
o.dialog = [...dlg.querySelectorAll('[role=status], .typed-row')].map(x => x.textContent)
;[...document.querySelectorAll('.dlg-foot button')].find(b => b.textContent === 'המרה').click()
await wait()
o.brackets = show()
o.kept = words() === kept
undo(docState.view.state, docState.view.dispatch)
o.undone = same(was)

// כתב עילי, ורשימה במספור אוטומטי שכולה עוברת
const list = (...items) =>
  N.ordered_list.create(
    { id: newId(), kind: 'decimal' },
    items.map(x => N.list_item.create(null, x))
  )
set(p('ענף', T('1', 'sup'), ' ירוק ועלה', T('2', 'sup'), ' נופל'), list([p('אחת'), p('עוד אחת')], [p('שתיים')]))
o.auto = [all(), show()]
// פריט אחד נשאר ברשימה, וסימן בתוך טבלה
const cell = (...c) => N.table_cell.create(null, c)
set(
  N.table.create({ id: newId() }, N.table_row.create(null, [cell(p('ענף (1) ירוק')), cell(p('עלה (2)'))])),
  list([p('אחת')], [p('שתיים')], [p('שלוש')])
)
o.table = [all(), show()]

// הערה שיש בה הערה נשארת, ומה שנמחק במעקב אינו סימן
set(
  p('ענף (א) עלה (ב) גזע (ג)'),
  p('א. אחת'),
  p('ב. שתיים', N.note.create({ id: 'n2', sys: foot }, T('פנימית'))),
  p('ג. שלוש')
)
o.inner = [typedNotes().blocked.length, all(), show()]
set(
  p('ענף ', schema.text('(א)', [schema.marks.del.create({ author: 'x', date: '' })]), ' עלה (א) גזע (ב)'),
  p('א. אחת'),
  p('ב. שתיים')
)
o.deleted = [all(), show()]

// הציון לפני המילה
const side = docState.sys(foot),
  saved = side.markSide
side.markSide = 'before'
set(p('ענף ירוק (א), ועלה(ב) נופל'), p('א. אחת'), p('ב. שתיים'))
o.before = [all(), show()]
// מספר עילי צמוד למילה הבאה: הציון השני לא עובר את הסימן הראשון, גם כשהראשון נשאר בטקסט, ושום אות לא אובדת
const tight = () =>
  set(p('ענף', T('1', 'sup'), 'ועלה', T('2', 'sup'), ' נופל', T('3', 'sup')), p('1. אחת'), p('2. שתיים'), p('3. שלוש'))
tight()
kept = words()
o.tight = [all(), show(), words() === kept]
tight()
const some = typedNotes()
o.tightSome = [typedToNotes(some, some.pairs.slice(1), foot), show(), words() === kept]
side.markSide = saved

// מעקב שינויים: שום מילה לא נעלמת
docState.meta.settings.track = true
set(p('ענף (א) ירוק (ב)'), p('א. אחת'), p('ב. שתיים'))
o.tracked = [all(), show()]
docState.meta.settings.track = false

// אין רשימה: הודעה, בלי חלון
set(p('ענף (א) ירוק'))
runCommand('typed_to_notes')
await wait(400)
o.none = [!!document.querySelector('.typed-dlg'), [...document.querySelectorAll('.toast')].at(-1)?.textContent]
return o
