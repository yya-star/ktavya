// השוואה ושילוב של זוגות מסמכים אקראיים (לפי זרע קבוע): דחיית כל השינויים מחזירה את המקור – טקסט ומבנה, קבלת כולם את הנוסח
// המתוקן, גם במסמך עצמו (קבלה ודחייה בפקודה) וגם בנוסח שמחושב לעימוד. כשהעיצוב לפי המתוקן – מתקבל בדיוק הוא, וכשהוא לפי
// המקור – הדחייה מחזירה בדיוק אותו, גם מזהים.
const { schema } = await import('ky/src/doc/schema.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { mergeCopies } = await import('ky/src/editor/compare/index.js')
const { applyAll, applyChanges } = await import('ky/src/editor/track/apply.js')
const { resolvedDoc, hasChanges } = await import('ky/src/editor/track/resolve.js')
const { changesIn } = await import('ky/src/editor/track/list.js')
const { EditorState } = await import('prosemirror-state')
const n = schema.nodes,
  m = schema.marks
const meta = newDocMeta('בדיקה')
const WORDS =
  'אמר רבי שמעון בן לוי כל המצוות שבתורה גדולה מידת הדין ומידה טובה של תשובה יש בה עיקר גדול ודבר קטן'.split(' ')

let seed = 1
const rnd = max => {
  seed = (seed * 1103515245 + 12345) % 2147483648
  return Math.floor((seed / 2147483648) * max)
}
const pick = list => list[rnd(list.length)]
const one = chance => rnd(chance) === 0
let count = 0
const id = () => 'q' + ++count
const words = k => Array.from({ length: k }, () => pick(WORDS)).join(one(6) ? ', ' : ' ')
const inline = (k, inNote) => {
  const out = []
  while (k-- > 0) {
    const marks = one(4) ? [m.bold.create()] : one(6) ? [m.color.create({ color: '#aa0000' })] : []
    out.push(schema.text(words(1 + rnd(5)) + (one(5) ? '' : ' '), marks))
    if (!inNote && one(4)) out.push(n.note.create({ id: id(), sys: pick(meta.systems).id }, inline(1 + rnd(2), true)))
    if (one(12)) out.push(n.hard_break.create())
    if (!inNote && one(14)) out.push(n.index_entry.create({ term: pick(WORDS) }))
  }
  return out
}
const para = () => n.paragraph.create({ id: id(), align: one(5) ? 'center' : null }, one(7) ? [] : inline(1 + rnd(4)))
const heading = () => n.heading.create({ id: id(), level: 1 + rnd(3) }, one(8) ? [] : inline(1, true))
const cell = () => n.table_cell.create(null, Array.from({ length: one(5) ? 2 : 1 }, para))
const tableOf = (rows, cols) =>
  n.table.create(
    null,
    Array.from({ length: rows }, () => n.table_row.create(null, Array.from({ length: cols }, cell)))
  )
const tall = () =>
  n.table.create(null, [
    n.table_row.create(null, [n.table_cell.create({ rowspan: 2 }, para()), cell()]),
    n.table_row.create(null, [cell()])
  ])
const item = depth =>
  n.list_item.create(null, [
    para(),
    ...(one(5) ? [para()] : []),
    ...(depth < 2 && one(5) ? [list(depth + 1)] : []),
    ...(one(12) ? [n.divider.create({ id: id(), kind: 'line' })] : [])
  ])
const list = (depth = 0) =>
  (one(2) ? n.bullet_list : n.ordered_list).create(
    { id: id() },
    Array.from({ length: 1 + rnd(4) }, () => item(depth))
  )
const SRC = ['data:image/gif;base64,R0lGODlhAQABAAAAACw=', 'data:image/gif;base64,R0lGODlhAQABAIAAACw=']
const block = depth => {
  const kind = rnd(20)
  if (kind < 9) return para()
  if (kind < 12) return heading()
  if (kind < 14) return list()
  if (kind === 14) return one(4) ? tall() : tableOf(1 + rnd(4), 1 + rnd(3))
  if (kind === 15) return n.divider.create({ id: id(), kind: pick(['line', 'ornament']) })
  if (kind === 16) return n.image.create({ id: id(), src: pick(SRC), caption: one(2) ? 'כיתוב' : '' })
  if (kind === 17) return pick([n.page_break, n.column_break, n.section_break]).create({ id: id() })
  if (kind === 18 && !depth)
    return n.blockquote.create(
      { id: id() },
      Array.from({ length: 1 + rnd(3) }, () => block(1))
    )
  if (kind === 19 && !depth) return n.title_page.create({ id: id() }, [para(), para()])
  return para()
}

// עריכה אקראית: אותו מסמך עם שינויים בכל עומק
const same = (node, content, attrs = node.attrs) => node.type.create(attrs, content, node.marks)
function editInline(node, inNote) {
  const kids = []
  node.forEach(child => {
    const kind = rnd(10)
    if (child.isText && kind < 3) {
      const parts = child.text.split(' '),
        at = rnd(parts.length)
      if (kind === 0) parts.splice(at, 1)
      else if (kind === 1) parts.splice(at, 0, pick(WORDS) + 'חדש')
      else parts[at] = pick(WORDS)
      const text = parts.join(' ')
      if (text) kids.push(schema.text(text, child.marks))
    } else if (child.isText && kind === 3) kids.push(child.mark(child.marks.length ? [] : [m.italic.create()]))
    else if (kind === 4 && one(2)) return
    else if (child.type.name === 'note' && kind < 8) kids.push(same(child, editInline(child, true)))
    else kids.push(child)
    if (one(14)) kids.push(...inline(1, inNote))
  })
  return kids
}
function editBlock(node) {
  if (node.isLeaf) return node.type.name === 'image' && one(3) ? same(node, null, { ...node.attrs, width: 40 }) : node
  if (node.isTextblock) return same(node, editInline(node), one(8) ? { ...node.attrs, align: 'left' } : node.attrs)
  return same(node, editBlocks(node))
}
function editBlocks(parent) {
  const { name } = parent.type,
    fresh = () =>
      name === 'table'
        ? n.table_row.create(null, Array.from({ length: parent.firstChild.childCount }, cell))
        : name.endsWith('_list')
          ? item(1)
          : /table_|title/.test(name)
            ? para()
            : block(1)
  const fixed =
    name === 'table_row' || (name === 'table' && parent.children.some(r => r.children.some(c => c.attrs.rowspan > 1)))
  const out = []
  parent.forEach((node, _offset, i) => {
    const kind = fixed || (name === 'list_item' && !i) ? 9 : rnd(18)
    if (kind === 0) return
    if (kind === 1) out.push(fresh())
    if (kind === 2) return out.push(fresh())
    if (kind === 3 && node.isTextblock && node.content.size > 1) {
      const at = 1 + rnd(node.content.size - 1)
      if (node.resolve(at).depth === 0)
        return out.push(
          same(node, node.content.cut(0, at)),
          same(node, node.content.cut(at), { ...node.attrs, id: id() })
        )
    }
    const last = out.at(-1)
    if (kind === 4 && node.isTextblock && last?.type === node.type) {
      out[out.length - 1] = same(last, last.content.append(node.content))
      return
    }
    if (kind === 5 && last && name !== 'list_item') return out.splice(-1, 0, node)
    out.push(kind < 12 ? editBlock(node) : node)
  })
  if (!out.length || (name === 'list_item' && out[0].type.name !== 'paragraph')) return parent.content
  return out
}
const newIds = node => {
  const walk = x =>
    x.isText ? x : x.type.create(x.attrs.id ? { ...x.attrs, id: id() } : x.attrs, x.children.map(walk), x.marks)
  return walk(node)
}
const joined = doc => schema.nodeFromJSON(doc.toJSON()) // קטעי טקסט צמודים באותו עיצוב מתאחדים

const LOOKS = { image: a => a.src + a.caption, divider: a => a.kind, heading: a => a.level }
function shape(node) {
  if (node.isText) return node.text
  const name = node.type.name + (LOOKS[node.type.name]?.(node.attrs) ?? '')
  const inner = node.children.map(shape).join('')
  return node.isInline ? '[' + name + ' ' + inner + ']' : '\n<' + name + '>' + inner + '</>'
}
const text = (doc, ids) => {
  const json = JSON.parse(JSON.stringify(doc.toJSON()))
  const walk = x => {
    if (x.type === 'text') return x
    if (x.attrs && !ids) delete x.attrs.id
    // טקסט צמוד באותו עיצוב הוא קטע אחד
    const list = []
    for (const child of (x.content || []).map(walk)) {
      const last = list.at(-1)
      if (child.type === 'text' && last?.type === 'text' && JSON.stringify(last.marks) === JSON.stringify(child.marks))
        last.text += child.text
      else list.push(child)
    }
    if (x.content) x.content = list
    return x
  }
  return JSON.stringify(walk(json))
}
// שינוי אחרי שינוי מהרשימה, בסדר אקראי, כמו בחלונית
const oneByOne = doc => {
  let state = EditorState.create({ doc })
  for (let list = changesIn(state.doc); list.length; list = changesIn(state.doc)) {
    const { from, to, kind } = pick(list)
    state = state.apply(applyChanges(state.tr, [{ from, to, kinds: [kind] }], true))
  }
  return state.doc
}
// רווחים כפולים, ניקוד ואותיות גדולות: הבדלים שהאפשרויות מתעלמות מהם
const vary = node => {
  if (node.isText)
    return schema.text(
      node.text.replace(/ /g, () => (one(3) ? '  ' : ' ')).replace(/ש/g, () => (one(3) ? 'שׁ' : 'ש')),
      node.marks
    )
  return node.type.create(node.attrs, node.children.map(vary), node.marks)
}
const level = text => text.replace(/[\u05c1 ]/g, '')
const source = doc => ({ doc, meta })
const settle = doc => {
  const state = EditorState.create({ doc })
  return [false, true].map(accept => applyAll(state.tr, accept).doc)
}
const diffAt = (a, b) => {
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  return [a.slice(Math.max(0, i - 120), i + 60), b.slice(Math.max(0, i - 120), i + 60)]
}

const failures = []
const stats = { pairs: 0, changes: 0 }
async function check(run) {
  seed = run * 7919
  count = 0
  const make = () =>
    joined(
      n.doc.create(
        null,
        Array.from({ length: 1 + rnd(9) }, () => block(0))
      )
    )
  const base = make(),
    edit = () => joined(n.doc.create(null, one(15) ? make().content : editBlocks(base)))
  let rev = edit()
  if (run % 3 === 0) rev = newIds(rev)
  base.check()
  rev.check()
  const fail = (what, got, want) => {
    if (got !== want) failures.push({ run, what, at: diffAt(got, want) })
    return got === want
  }
  const both = (name, doc, was, now, exact) => {
    doc.check()
    const [rejected, accepted] = settle(doc)
    if (hasChanges(rejected) || hasChanges(accepted)) failures.push({ run, what: name + ' marks' })
    fail(name + ' reject', shape(rejected), shape(was)) &&
      exact === 'base' &&
      fail(name + ' reject exact', text(rejected, true), text(was, true))
    fail(name + ' accept', shape(accepted), shape(now)) &&
      exact === 'rev' &&
      fail(name + ' accept exact', text(accepted), text(now))
    fail(name + ' original', shape(resolvedDoc(doc, false)), shape(was))
    fail(name + ' final', shape(resolvedDoc(doc, true)), shape(now))
  }
  const by = (copy, author) => ({ source: source(copy), author })
  const options = { letters: run % 4 === 0 }
  const first = await mergeCopies(source(base), [by(rev, 'כהן')], { options })
  both('compare', first.doc, base, rev, 'rev')
  const kept = await mergeCopies(source(base), [by(rev, 'כהן')], { look: -1 })
  both('compare look', kept.doc, base, rev, 'base')
  const ids = new Set()
  first.doc.descendants(node => {
    if (node.attrs.id && ids.size === ids.add(node.attrs.id).size) failures.push({ run, what: 'id ' + node.attrs.id })
  })
  if (run % 5 === 0) fail('one by one', shape(oneByOne(first.doc)), shape(rev))
  if (run % 4 === 0) {
    const loose = { options: { ignoreSpace: true, ignoreNikud: true, ignoreCase: true } }
    const [same, other] = [vary(base), vary(rev)]
    if (hasChanges((await mergeCopies(source(base), [by(same, 'כהן')], loose)).doc))
      failures.push({ run, what: 'options same' })
    const { doc } = await mergeCopies(source(base), [by(other, 'כהן')], loose)
    doc.check()
    const [rejected, accepted] = settle(doc)
    fail('options reject', level(shape(rejected)), level(shape(base)))
    fail('options accept', level(shape(accepted)), level(shape(rev)))
  }
  stats.pairs++
  stats.changes += hasChanges(first.doc) ? 1 : 0
  if (run % 2) {
    // שילוב: עותק שני בלי תיקונים, אותו עותק פעמיים, ושני מתקנים שונים
    both(
      'one',
      (await mergeCopies(source(base), [by(base, 'לוי'), by(rev, 'כהן')], { look: -1 })).doc,
      base,
      rev,
      'base'
    )
    both(
      'twice',
      (await mergeCopies(source(base), [by(rev, 'לוי'), by(rev, 'כהן')], { look: 1 })).doc,
      base,
      rev,
      'rev'
    )
    const other = edit()
    const two = (await mergeCopies(source(base), [by(rev, 'לוי'), by(other, 'כהן')], { look: -1 })).doc
    two.check()
    const [rejected, accepted] = settle(two)
    accepted.check()
    fail('combine reject', text(rejected, true), text(base, true))
    // התיקונים של האחר נדחים, ושל הראשון ברשימה מתקבלים: התוצאה היא העותק שלו
    const author = (doc, accept, name) => applyAll(EditorState.create({ doc }).tr, accept, name).doc
    fail('combine first', shape(author(author(two, false, 'כהן'), true, 'לוי')), shape(rev))
    fail('combine views', shape(resolvedDoc(two, true)), shape(accepted))
  }
}
const from = globalThis.__from || 1
for (let run = from; run < from + 700 && failures.length < 6; run++) {
  try {
    await check(run)
  } catch (e) {
    failures.push({ run, error: e.message, at: e.stack.split('\n').slice(1, 5) })
  }
}
return { ...stats, failures }
