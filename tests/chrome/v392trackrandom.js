// מעקב אחר שינויים – עריכות אקראיות (לפי זרע קבוע): קבלת הכול שווה לאותן עריכות בלי מעקב, דחיית הכול שווה למסמך המקורי,
// הנוסח הסופי והמקורי שמחושבים לעימוד ולייצוא שווים להם, וביטול של הכול מחזיר את המקור בדיוק
const { app } = await import('ky/src/ctx.js')
const { schema } = await import('ky/src/doc/schema.js')
const { applyAll } = await import('ky/src/editor/track/apply.js')
const { resolvedDoc, hasChanges } = await import('ky/src/editor/track/resolve.js')
const { EditorState, TextSelection } = await import('prosemirror-state')
const { services } = await import('ky/src/ctx/services.js')
const { undo } = await import('prosemirror-history')
const { Slice, Fragment } = await import('prosemirror-model')
await app.file.newDoc('plain')
await new Promise(r => setTimeout(r, 300))
app.meta.settings.track = true
app.meta.settings.triggers = false
const n = schema.nodes
const text = (s, ...marks) => schema.text(s, marks)
const p = (...c) => n.paragraph.create(null, c)
const note = s => n.note.create({ id: 'n' + s.length, sys: app.meta.systems[0].id }, text(s))
const cell = s => n.table_cell.create(null, p(text(s)))
const start = () =>
  n.doc.create(null, [
    n.heading.create({ level: 1 }, text('כותרת ראשונה')),
    p(text('פסקה ראשונה עם '), text('מילים מודגשות', schema.marks.bold.create()), text(' ועוד טקסט')),
    p(text('לפני ההערה'), note('תוכן ההערה הראשונה'), text(' אחרי ההערה')),
    p(),
    n.bullet_list.create(null, [
      n.list_item.create(null, p(text('פריט אחד'))),
      n.list_item.create(null, p(text('פריט שני ארוך'))),
      n.list_item.create(null, p(text('פריט שלישי')))
    ]),
    n.divider.create({ kind: 'line' }),
    n.table.create(null, [
      n.table_row.create(null, [cell('תא אחד'), cell('תא שני')]),
      n.table_row.create(null, [cell('תא שלישי'), cell('תא רביעי')])
    ]),
    n.heading.create({ level: 2 }, text('כותרת שנייה')),
    p(text('פסקה לפני אחרונה')),
    p(text('סוף המסמך'))
  ])

// המקומות שהסמן יכול לעמוד בהם בנוסח הסופי: לכל פסקה סופית – המקום של כל אות במסמך
function cursors(doc, tracked) {
  const out = []
  let open = null
  doc.descendants((node, pos, parent, index) => {
    if (tracked && node.attrs.tc?.del && !node.isTextblock) return false
    if (!node.isTextblock) return true
    if (!open) out.push((open = { at: [], holder: parent.type.name, blocks: [] }))
    if (!open.at.length) open.at.push(pos + 1)
    open.blocks.push(pos)
    node.forEach((child, off) => {
      if (tracked && child.marks.some(m => m.type.name === 'del')) return
      const from = pos + 1 + off
      for (let i = 1; i <= child.nodeSize; i++) if (child.isText || i === child.nodeSize) open.at.push(from + i)
    })
    if (!(tracked && node.attrs.tc?.del)) open = null
    return false
  })
  return out
}
// ביאורים שנראים, ובלוקים שנמחקים בשלמותם: אותו סדר בשני המסמכים
function places(doc, tracked, test) {
  const out = []
  doc.descendants((node, pos) => {
    if (tracked && (node.attrs.tc?.del || node.marks.some(m => m.type.name === 'del')) && !node.isTextblock)
      return false
    if (test(node)) out.push(pos)
    return true
  })
  return out
}
// הצורה להשוואה: מבנה, סוג וטקסט, בלי מזהים ובלי מאפיינים. types – גם סוג הפסקה
function shape(node, types) {
  if (node.isText) return node.text
  const inner = []
  node.forEach(c => inner.push(shape(c, types)))
  if (node.type.name === 'doc') return inner.join('\n')
  const name = !types && node.isTextblock ? 'p' : node.type.name + (node.attrs.level || '')
  return node.isInline ? '[' + name + ' ' + inner.join('') + ']' : '<' + name + '>' + inner.join('') + '</>'
}
const pure = json => JSON.stringify(json, (k, v) => (k === 'id' ? undefined : v))

function run(seed, count, trace) {
  let s = seed
  const rnd = max => {
    s = (s * 1103515245 + 12345) % 2147483648
    return Math.floor((s / 2147483648) * max)
  }
  const doc0 = start()
  app.view.updateState(
    app.makeState ? app.makeState(doc0) : EditorState.create({ doc: doc0, plugins: app.view.state.plugins })
  )
  let plain = EditorState.create({ doc: doc0 })
  const log = []
  const words = ['אב', 'ג', ' ', 'חדש ', 'ab', 'שלום עולם']
  const both = (from, to, edit) => {
    for (const side of ['plain', 'track']) {
      const state = side === 'plain' ? plain : app.view.state
      const all = cursors(state.doc, side === 'track')
      const a = all[from[0]]?.at[from[1]],
        b = all[to[0]]?.at[to[1]]
      if (a == null || b == null)
        throw Error('מקום חסר ' + side + ' ' + JSON.stringify([from, to]) + ' ' + log.join(' | '))
      const tr = state.tr.setSelection(TextSelection.create(state.doc, a, b))
      edit(tr, a, b)
      if (side === 'plain') plain = state.apply(tr)
      else app.view.dispatch(tr)
    }
  }
  // פעולה על ביאור או על בלוק שלם. edit מקבל את המקום שלו בכל אחד מהמסמכים
  const each = (test, which, edit) => {
    const at = places(plain.doc, false, test)
    if (!at.length) return
    const i = which % at.length
    const tr = plain.tr
    edit(tr, at[i])
    plain = plain.apply(tr)
    const tracked = app.view.state.tr
    edit(tracked, places(app.view.state.doc, true, test)[i])
    app.view.dispatch(tracked)
  }
  const isBlock = name => node => node.type.name === name
  for (let i = 0; i < count; i++) {
    // בחלק מהריצות מחבר אחר ממשיך באמצע
    app.prefs.authorName = seed % 2 && i > count / 2 ? 'לוי' : 'כהן'
    const all = cursors(plain.doc)
    const k = rnd(all.length),
      o = rnd(all[k].at.length),
      kind = rnd(15),
      w = words[rnd(words.length)]
    // סוף הטווח: באותה פסקה, או בפסקה סמוכה באותו סוג של מקום
    let k2 = k,
      o2 = Math.min(all[k].at.length - 1, o + 1 + rnd(5))
    if (rnd(3) === 0 && all[k + 1] && all[k + 1].holder === all[k].holder && !/table/.test(all[k].holder)) {
      const between = plain.doc.slice(all[k].at.at(-1), all[k + 1].at[0]).content
      let atoms = false
      between.descendants(x => void (atoms ||= x.isBlock && x.isLeaf && !x.isTextblock))
      if (!atoms) {
        k2 = k + 1
        o2 = rnd(all[k2].at.length)
      }
    }
    log.push([kind, k, o, k2, o2, w].join(','))
    if (kind <= 2) both([k, o], [k, o], tr => tr.insertText(w))
    else if (kind <= 5) both([k, o], [k2, o2], tr => tr.deleteSelection())
    else if (kind === 6) both([k, o], [k2, o2], tr => tr.insertText(w))
    else if (kind === 7) {
      if (all[k].holder === 'list_item') both([k, o], [k, o], (tr, a) => tr.split(a, 2))
      else both([k, o], [k, o], (tr, a) => tr.split(a))
    } else if (kind === 8)
      both([k, o], [k, o], tr => tr.replaceSelection(new Slice(Fragment.from([p(text('הד')), p(text('בקה'))]), 1, 1)))
    else if (kind === 9) both([k, o], [k, o], tr => tr.insert(tr.selection.from, note(w + 'הערה')))
    else if (kind === 10) both([k, 0], [k, 0], (tr, a) => tr.insert(tr.doc.resolve(a).before(), p(text(w))))
    else if (kind === 11) {
      if (all[k].holder === 'doc')
        both([k, 0], [k, 0], (tr, a) => tr.insert(tr.doc.resolve(a).before(), n.divider.create({ kind: 'line' })))
    } else if (kind === 12) {
      const name = ['divider', 'table_row', 'table', 'note'][rnd(4)]
      const rows = places(plain.doc, false, isBlock(name)).length
      if (name !== 'table_row' || rows > 1)
        each(isBlock(name), o, (tr, pos) => tr.delete(pos, pos + tr.doc.nodeAt(pos).nodeSize))
    } else if (kind === 13) each(isBlock('note'), k, (tr, pos) => tr.insert(pos + 1, text(w)))
    else
      each(isBlock('table'), k, (tr, pos) =>
        tr.insert(pos + 1, n.table_row.create(null, [cell('שורה'), cell('חדשה ' + w)]))
      )
    if (trace) {
      const now = shape(resolvedDoc(app.view.state.doc), false),
        want = shape(plain.doc, false)
      if (now !== want) return { seed, step: i, op: log.at(-1), before: log.slice(-3), now, want }
      const back = shape(resolvedDoc(app.view.state.doc, false), true)
      if (back !== shape(doc0, true))
        return { seed, step: i, op: log.at(-1), log: log.slice(-3), back, orig: shape(doc0, true) }
    }
  }
  const doc = app.view.state.doc
  const accepted = applyAll(app.view.state.tr, true).doc,
    rejected = applyAll(app.view.state.tr, false).doc
  doc.check()
  accepted.check()
  rejected.check()
  const same = {
    accept: shape(accepted) === shape(plain.doc),
    reject: pure(rejected.toJSON()) === pure(doc0.toJSON()),
    final: pure(resolvedDoc(doc, true).toJSON()) === pure(accepted.toJSON()),
    original: pure(resolvedDoc(doc, false).toJSON()) === pure(rejected.toJSON()),
    clean: !hasChanges(accepted) && !hasChanges(rejected)
  }
  let steps = 0
  while (undo(app.view.state, app.view.dispatch) && steps < 2000) steps++
  same.undo = pure(app.view.state.doc.toJSON()) === pure(doc0.toJSON())
  const bad = Object.keys(same).filter(key => !same[key])
  if (!bad.length) return null
  if (trace)
    return { seed, bad, r: shape(rejected, true), o: shape(doc0, true), a: shape(accepted), p: shape(plain.doc) }
  return { seed, bad }
}

const TRACE = false
const failures = []
let runs = 0
for (let seed = 1; seed <= 400; seed++) {
  runs++
  let r
  try {
    r = run(seed * 7919, 4 + (seed % 25), TRACE)
  } catch (e) {
    r = { seed, error: e.message, at: TRACE ? e.stack.split('\n').slice(1, 4) : undefined }
  }
  if (r) failures.push(r)
  if (failures.length > 3) break
}
app.meta.settings.track = false
return { runs, failures, errors: services.errors.length }
