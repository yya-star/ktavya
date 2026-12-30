// @ts-check
// שינוי רשימות בחיבור רושם: החלת תבנית וביטול. כל פעולה מחזירה טרנזקציה אחת (צעד ביטול אחד), או הודעה כשאי אפשר לבצע
// אותה. ערך המספור והכניסות – listvalue.js. במסמך Word – word/wordlistedit.js
import { Selection, TextSelection } from 'prosemirror-state'
import { Fragment } from 'prosemirror-model'
import { schema } from '../doc/schema.js'
import { newId } from '../util.js'
import { LISTS, listAt, resolveLists, specOf } from '../doc/listlabels.js'
import { bulletLevel, cleanLevels, kindOf, sameFormat, shiftLevel } from '../doc/listformat.js'

/** @typedef {import('../doc/listformat.js').ListLevel} ListLevel */
/** @typedef {{ spec?: ListLevel, levels?: ListLevel[], start?: number }} ListFormat spec – תבנית של רמה אחת, כתובה כמו לרמה
 * הראשונה; levels – רשימה מרובת רמות, ו־start המספר שממנו היא מתחילה */
/** @typedef {import('prosemirror-state').Transaction | string | null} Result */
/** @typedef {import('prosemirror-state').EditorState} EditorState */

const { ordered_list: ordered, bullet_list: bullets, list_item: item, paragraph } = schema.nodes
const isList = node => LISTS.has(node?.type.name)
const HEADING = 'כותרת לא יכולה להיות פריט ברשימה. למספור כותרות: לשונית ״כותרות״, ״מספור כותרות״.'
const TABLE = 'בתוך תא של טבלה אין רשימות. אפשר להקליד את המספר בתחילת הפסקה.'

/** תבליט רגיל: הצורה שלו נקבעת לפי העומק */
export const AUTO_BULLET = { fmt: 'bullet', text: '' }
/** @param {ListLevel} spec @param {number} depth @returns {ListLevel} */
const concrete = (spec, depth) => (spec.fmt === 'bullet' && !spec.text ? { ...spec, ...bulletLevel(depth) } : spec)

/** @param {ListLevel} spec @param {{ level: number, depth: number }} list */
const atLevel = (spec, { level, depth }) => shiftLevel(concrete(spec, depth), level)

/** @param {ListLevel} [spec] */
const listType = spec => (spec?.fmt === 'bullet' ? bullets : ordered)
/** הסוג והמאפיינים של רשימה שזאת התבנית שלה @param {ListFormat} format @param {number} depth */
function shapeOf({ spec, levels, start }, depth) {
  const top = levels ? levels[0] : concrete(spec, depth),
    type = listType(top),
    kind = kindOf(top, 0),
    plain = !levels && !top.ind && (type === bullets ? sameFormat(top, bulletLevel(depth)) : !!kind)
  return {
    type,
    attrs: {
      levels: plain ? null : cleanLevels(levels || [top]),
      base: 0,
      ...(type === ordered ? { kind: kind || 'decimal', ...(start == null ? {} : { order: start, cont: false }) } : {})
    }
  }
}

/** @param {EditorState} state */
function selectedBlocks({ doc, selection: { from, to } }) {
  /** @type {{ node: any, pos: number }[]} */
  const out = []
  doc.nodesBetween(from, to, (node, pos) => {
    if (node.isTextblock) out.push({ node, pos })
    return !node.isTextblock
  })
  return out
}
/** הרשימה הפנימית של פסקה @param {any} doc @param {number} pos */
const listOf = (doc, pos) => listAt(doc.resolve(pos))

/** מחליף קטע שסדר הפסקאות בו נשמר, ומחזיר את הבחירה לאותן פסקאות
 * @param {any} tr @param {number} from @param {number} to @param {any[]} nodes */
function replaceKeeping(tr, from, to, nodes) {
  const texts = (doc, a, b) => {
    /** @type {number[]} */
    const out = []
    doc.nodesBetween(a, b, (n, pos) => {
      if (n.isTextblock && pos >= a && pos < b) out.push(pos + 1)
      return !n.isTextblock
    })
    return out
  }
  const old = texts(tr.doc, from, to),
    ends = [tr.selection.anchor, tr.selection.head].map(at => {
      const i = old.filter(start => start <= at).length - 1
      return i < 0 || at < from || at > to ? null : { i, off: at - old[i] }
    }),
    content = Fragment.from(nodes)
  tr.replaceWith(from, to, content)
  const now = texts(tr.doc, from, from + content.size)
  if (ends.every(e => e && now[e.i] != null)) {
    const [a, b] = ends.map(e => tr.doc.resolve(now[e.i] + e.off))
    tr.setSelection(a.parent.inlineContent && b.parent.inlineContent ? TextSelection.between(a, b) : Selection.near(b))
  }
  return tr
}

// ---------- החלת תבנית ----------
/** @param {EditorState} state @param {ListFormat} format @param {{ toggle?: boolean }} [opts] toggle – אם זו כבר התבנית
 * של כל מה שנבחר, הרשימה מתבטלת @returns {Result} */
export function applyList(state, format, { toggle = true } = {}) {
  const blocks = selectedBlocks(state)
  if (!blocks.length) return null
  const lists = blocks.map(b => listOf(state.doc, b.pos))
  if (lists.some(l => !l)) return convert(state, format)
  if (toggle && lists.every(l => already(l, format))) return unlist(state)
  return format.levels ? setRoots(state, blocks, format) : setLists(state, blocks, format)
}
/** @param {any} list @param {ListFormat} format */
const already = (list, { spec, levels }) =>
  levels
    ? !!list.governor && JSON.stringify(list.governor.levels) === JSON.stringify(cleanLevels(levels))
    : sameFormat(list.spec, atLevel(spec, list))

// רשימה מרובת רמות חלה על הרשימה שקובעת את התבניות, ואם אין כזאת – על הרשימה החיצונית. מה שבתוכה הולך אחריה
/** @param {EditorState} state @param {{ pos: number }[]} blocks @param {ListFormat} format */
function setRoots(state, blocks, format) {
  const { tr, doc } = state,
    roots = new Set()
  for (const { pos } of blocks) {
    const $pos = doc.resolve(pos),
      ruler = listAt($pos)?.governor
    if (ruler && ruler.levels.length > 1) {
      roots.add(ruler.root)
      continue
    }
    for (let d = 1; d <= $pos.depth; d++)
      if (isList($pos.node(d))) {
        roots.add($pos.before(d))
        break
      }
  }
  const alike = connected(state)
  for (const pos of new Set([...roots].flatMap(alike))) {
    const node = doc.nodeAt(pos),
      { type, attrs } = shapeOf({ levels: format.levels, ...(roots.has(pos) ? { start: format.start } : {}) }, 0),
      // רשימה שעומדת ברמה פנימית נשארת בה
      base = node.attrs.levels?.length > 1 ? node.attrs.base : 0
    if (base) tr.setNodeMarkup(pos, listType(attrs.levels[base]), { ...node.attrs, levels: attrs.levels })
    else tr.setNodeMarkup(pos, type, { ...node.attrs, ...attrs })
    node.descendants((n, off) => {
      if (isList(n) && n.attrs.levels) tr.setNodeMarkup(pos + 1 + off, null, { ...n.attrs, levels: null, base: 0 })
      return !n.isTextblock
    })
  }
  return tr
}

/** @param {EditorState} state @param {{ pos: number }[]} blocks @param {ListFormat} format */
function setLists(state, blocks, format) {
  const { tr } = state
  // סימון של חלק מהפריטים: רק הם מקבלים את התבנית, והפריטים שאחריהם ממשיכים את המספור הקודם
  if (!state.selection.empty) isolate(tr, state.doc, blocks)
  const seen = new Set(),
    alike = connected(state)
  for (const { pos } of blocks) {
    const at = tr.mapping.map(pos),
      list = listOf(tr.doc, at)
    if (!list || seen.has(list.pos)) continue
    seen.add(list.pos)
    setSpec(tr, list, () => atLevel(format.spec, list), alike)
  }
  return tr
}
// תבנית שלא נאמר בה כלום על ההזחה לא משנה אותה; null – חזרה להזחה הרגילה
/** @param {ListLevel} next @param {ListLevel} old @returns {ListLevel} */
const keepIndent = (next, old) => {
  const { ind = old.ind, ...rest } = next
  return ind ? { ...rest, ind } : rest
}
/** כשיש סמן בלי סימון, השינוי חל על כל הרצף: גם על רשימות שממשיכות את המספור שלה, כדי שהוא לא יתנתק
 * @param {EditorState} state @returns {(pos: number) => number[]} */
export function connected(state) {
  if (!state.selection.empty) return pos => [pos]
  const { lists } = resolveLists(state.doc)
  return pos => {
    const chain = lists.find(l => l.pos === pos)?.chain
    return lists.filter(l => l.pos === pos || l.chain === chain).map(l => l.pos)
  }
}
/** משנה את התבנית של רשימה, או של הרמה שלה ברשימה מרובת רמות. alike – הרשימות שמשתנות איתה
 * @param {any} tr @param {any} list @param {(spec: ListLevel) => ListLevel} change @param {(pos: number) => number[]} alike */
export function setSpec(tr, list, change, alike) {
  const { governor, governed, level, spec, pos, depth } = list
  if (governed && (governor.levels.length > 1 || level)) {
    const next = change(spec),
      levels = cleanLevels(governor.levels.map((old, l) => (l === level ? keepIndent(next, old) : old))) || []
    for (const root of alike(governor.root)) {
      const { attrs } = tr.doc.nodeAt(root)
      tr.setNodeMarkup(root, listType(levels[attrs.base]), { ...attrs, levels })
    }
    return tr
  }
  const { type, attrs } = shapeOf({ spec: keepIndent(change(spec), spec) }, depth)
  for (const at of alike(pos)) tr.setNodeMarkup(at, type, { ...tr.doc.nodeAt(at).attrs, ...attrs })
  return tr
}
/** @param {any} tr @param {any} doc @param {{ pos: number }[]} blocks */
function isolate(tr, doc, blocks) {
  const first = listOf(doc, blocks[0].pos),
    last = listOf(doc, blocks.at(-1).pos)
  if (!first || first.pos !== last?.pos || first.governed) return
  const itemAt = pos => doc.resolve(pos).before(first.d + 1),
    end = itemAt(blocks.at(-1).pos),
    after = end + doc.nodeAt(end).nodeSize
  // מהסוף להתחלה, כדי שהמקומות לא ישתנו
  if (after < first.pos + first.node.nodeSize - 1)
    splitAt(tr, after, first.node.type === ordered ? { cont: true, order: 1 } : {})
  if (itemAt(blocks[0].pos) > first.pos + 1) splitAt(tr, itemAt(blocks[0].pos), { order: 1, cont: false })
}

/** חותך את הרשימה לפני פריט. החלק השני רשימה לעצמה, צמודה לראשון @param {any} tr @param {number} itemPos
 * @param {any} attrs @param {any} [type] */
export function splitAt(tr, itemPos, attrs, type) {
  const $at = tr.doc.resolve(itemPos),
    list = $at.parent
  tr.split(itemPos, 1, [{ type: type || list.type, attrs: { ...list.attrs, id: newId(), ...attrs } }])
  return tr.setNodeMarkup($at.before(), null, { ...list.attrs, tight: true })
}

// ---------- מפסקאות לרשימה ----------
/** פסקאות, ורשימות שביניהן, נעשות רשימה אחת. כותרות, טבלאות ותמונות נשארות במקומן
 * @param {EditorState} state @param {ListFormat} format @returns {Result} */
function convert(state, format) {
  const { $from, $to } = state.selection,
    range = $from.blockRange($to)
  if (!range) return null
  const { parent } = range
  for (let d = range.depth; d > 0; d--) if (/^table/.test($from.node(d).type.name)) return TABLE
  const outer = listAt(state.doc.resolve(range.start)),
    depth = outer ? outer.depth + 1 : 0,
    { type, attrs } = shapeOf(format, depth),
    /** @type {any[]} */
    out = []
  let from = range.start,
    first = range.startIndex,
    /** @type {any} */
    open = null,
    made = 0
  // כמו ב־Word: פסקה שאחרי רשימה באותה תבנית מצטרפת אליה
  const before = first ? parent.child(first - 1) : null,
    fits = node => isList(node) && node.type === type && already({ ...specOf(node, 0, depth, null), depth }, format)
  if (fits(before) && parent.child(first).type === paragraph) {
    first--
    from -= before.nodeSize
  }
  const numbers = new Map(resolveLists(state.doc).lists.map(l => [l.pos, l.first]))
  const flush = () => {
    if (open) out.push(open.type.create(open.attrs, open.items))
    open = null
  }
  const add = (li, own) => {
    open ||= { type, attrs: own || { id: newId(), ...attrs }, items: [] }
    open.items.push(li)
  }
  for (let i = first, pos = from; i < range.endIndex; pos += parent.child(i++).nodeSize) {
    const child = parent.child(i),
      whole = fits(child)
    if (child.type === paragraph) add(item.create(null, child), null)
    else if (whole) child.forEach(li => add(li, child.attrs))
    else if (isList(child)) {
      // רשימה אחרת שרק חלק ממנה סומן: השאר נשאר כמו שהוא
      const [head, mid, tail] = byChoice(child, pos, state.selection)
      if (head.length) {
        flush()
        out.push(child.type.create({ ...child.attrs, tight: true }, head))
      }
      for (const li of mid) add(li, null)
      if (tail.length) {
        flush()
        const order = (numbers.get(pos) || 1) + child.childCount - tail.length
        out.push(child.type.create({ ...child.attrs, id: newId(), order, cont: true }, tail))
      }
    } else {
      flush()
      out.push(child)
      continue
    }
    if (i >= range.startIndex) made++
  }
  flush()
  if (!made) return selectedBlocks(state).some(b => b.node.type.name === 'heading') ? HEADING : null
  if (!parent.canReplaceWith(first, range.endIndex, type)) return null
  return replaceKeeping(state.tr, from, range.end, out)
}
/** פריטי הרשימה: מה שלפני הבחירה, מה שבתוכה ומה שאחריה @param {any} list @param {number} pos @param {{from: number, to: number}} sel
 * @returns {any[][]} */
function byChoice(list, pos, { from, to }) {
  /** @type {any[][]} */
  const out = [[], [], []]
  list.forEach((li, off) => {
    const at = pos + 1 + off
    out[at + li.nodeSize <= from ? 0 : at >= to ? 2 : 1].push(li)
  })
  return out
}

// ---------- ביטול ----------
/** הפריטים שנבחרו חוזרים להיות פסקאות רגילות. מה שלפניהם ואחריהם נשאר ברשימה, והמספור ממשיך
 * @param {EditorState} state @returns {Result} */
export function unlist(state) {
  const { tr, doc } = state,
    chosen = new Set(selectedBlocks(state).map(b => b.pos)),
    info = new Map(resolveLists(doc).lists.map(l => [l.pos, l])),
    tops = new Set()
  for (const pos of chosen) {
    const $pos = doc.resolve(pos)
    let d = 1
    while (d <= $pos.depth && !isList($pos.node(d))) d++
    if (d <= $pos.depth) tops.add($pos.before(d))
  }
  if (!tops.size) return null
  let kept = false // חלק מהרשימה החיצונית כבר נשאר לפני המקום הזה
  /** inside – האם הרשימה עדיין בתוך הפריט שהייתה בו @param {any} list @param {number} pos @param {boolean} inside
   * @returns {any[]} */
  const flat = (list, pos, inside) => {
    const out = [],
      own = info.get(pos)
    let keep = [],
      parts = 0
    const flush = () => {
      if (!keep.length) return
      const attrs = { ...list.attrs }
      if (keep.length < list.childCount) attrs.tight = false
      if (parts++) Object.assign(attrs, { id: newId(), cont: true })
      // רשימה פנימית שיצאה מהרשימה שקבעה את התבנית שלה לוקחת אותה איתה
      if (!inside && own.governed && !attrs.levels)
        Object.assign(attrs, { levels: own.governor.levels, base: own.level, cont: kept || parts > 1 })
      out.push(list.type.create(attrs, keep))
      keep = []
      if (!inside || own.depth === 0) kept = true
    }
    list.forEach((li, off) => {
      const start = pos + 1 + off + 1,
        picked = chosen.has(start),
        rest = []
      if (picked) flush()
      li.forEach((c, o2, k) => {
        if (k) rest.push(...(isList(c) ? flat(c, start + o2, !picked) : [c]))
      })
      if (picked) out.push(li.firstChild, ...rest)
      else keep.push(item.create(li.attrs, [li.firstChild, ...rest]))
    })
    flush()
    return out
  }
  for (const pos of [...tops].reverse()) {
    const list = doc.nodeAt(pos)
    kept = false
    replaceKeeping(tr, pos, pos + list.nodeSize, flat(list, pos, true))
  }
  return tr
}
