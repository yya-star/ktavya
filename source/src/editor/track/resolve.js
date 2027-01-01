// @ts-check
// הנוסח הסופי (כל השינויים מתקבלים) והנוסח המקורי (כולם נדחים), בלי לשנות את המסמך: לעימוד ולהדפסה בתצוגות האלה, לייצוא,
// לספירה ולהעתקה. צמתים שלא השתנו נשארים אותם צמתים, ולכן בכל עריכה מחושבת מחדש רק הפסקה שהשתנתה.
import { Fragment, Slice } from 'prosemirror-model'
import { EditorState } from 'prosemirror-state'
import { changeOf, isWhole } from './marks.js'
import { joinParagraph, mergeEnds, retouch } from './join.js'
import { withoutRows } from './rows.js'

/** @typedef {import('prosemirror-model').Node} Node */

/** @type {WeakMap<any, boolean>} */
const changed = new WeakMap()
/** האם יש בצומת שינוי כלשהו, בו או בתוכו @param {Node} node @returns {boolean} */
export function hasChanges(node) {
  if (node.isText) return !!(changeOf(node, 'ins') || changeOf(node, 'del'))
  let known = changed.get(node)
  if (known == null) {
    known = !!(changeOf(node, 'ins') || changeOf(node, 'del')) || node.children.some(hasChanges)
    changed.set(node, known)
  }
  return known
}

/** בנוסח הסופי יורד מה שנמחק, ובנוסח המקורי מה שנוסף @param {boolean} final @returns {'ins' | 'del'} */
const dropped = final => (final ? 'del' : 'ins')

const caches = { ins: new WeakMap(), del: new WeakMap() }
/** בלי מה שיורד ובלי סימוני השינוי. פסקה שהסוף שלה יורד נשארת מסומנת, ומתחברת אחר כך (joinParagraph)
 * @param {Node} node @param {'ins' | 'del'} drop @returns {Node} */
function clean(node, drop) {
  if (!hasChanges(node)) return node
  let out = caches[drop].get(node)
  if (out) return out
  const joins = !node.isInline && !isWhole(node) && node.attrs.tc?.[drop]
  out = node.isText
    ? node
    : node.type.create(
        node.attrs.tc ? { ...node.attrs, tc: joins ? { [drop]: node.attrs.tc[drop] } : null } : node.attrs,
        cleanAll((node.type.name === 'table' ? withoutRows(node, drop) : node).content, drop),
        node.marks
      )
  if (node.isInline) out = out.mark(node.marks.filter(m => m.type.name !== 'ins' && m.type.name !== 'del'))
  caches[drop].set(node, out)
  return out
}
function cleanAll(fragment, drop) {
  const kept = []
  fragment.forEach(child => {
    if ((child.isInline || isWhole(child)) && changeOf(child, drop)) return
    const next = clean(child, drop)
    // טבלה, רשימה או ציטוט שכל מה שהיה בהם ירד
    if (next !== child && next.isBlock && !next.isTextblock && !next.isLeaf && !next.childCount) return
    kept.push(next)
  })
  return Fragment.from(kept)
}

const docs = { ins: new WeakMap(), del: new WeakMap() }
/** @param {Node} doc @param {boolean} [final] true – הנוסח הסופי, false – המקורי @returns {Node} */
export function resolvedDoc(doc, final = true) {
  if (!hasChanges(doc)) return doc
  const drop = dropped(final)
  let out = docs[drop].get(doc)
  if (out) return out
  out = clean(doc, drop)
  if (!out.childCount) out = out.type.createAndFill(out.attrs)
  const joins = []
  out.descendants((node, pos) => {
    if (node.isTextblock && node.attrs.tc) joins.push(pos)
    return !node.isTextblock
  })
  if (joins.length) {
    const { tr } = EditorState.create({ doc: out })
    for (const pos of joins.reverse()) joinParagraph(tr, pos)
    out = tr.doc
  }
  docs[drop].set(doc, out)
  return out
}

/** הטקסט בלי מה שנמחק @param {Node} node */
export const finalText = node => (hasChanges(node) ? clean(node, 'del').textContent : node.textContent)

/** בלי מה שנמחק @param {readonly Node[]} nodes תוכן של שורה @returns {Node[]} */
export const finalInline = nodes => nodes.filter(child => !changeOf(child, 'del'))

/** הצומת כולו נמחק, עד סופו @param {Node} node @returns {boolean} */
function gone(node) {
  if (node.isInline || isWhole(node)) return !!changeOf(node, 'del')
  return node.isTextblock
    ? !!changeOf(node, 'del') && node.children.every(gone)
    : !!node.childCount && node.children.every(gone)
}
/** בלוקים שכלי עומד לסדר או להמיר: בלי מה שנמחק, שנשאר במקומו ואינו חלק מהנוסח
 * @param {readonly Node[]} nodes @returns {readonly Node[]} */
export function finalBlocks(nodes) {
  if (!nodes.some(hasChanges)) return nodes
  return finalSlice(new Slice(Fragment.from(nodes.filter(node => !gone(node))), 0, 0)).content.content
}

/** מה שמועתק ומודבק: הנוסח הסופי, בלי סימוני שינוי @param {Slice} slice */
export function finalSlice(slice) {
  if (!slice.content.content.some(hasChanges)) return slice
  const plain = fragment => {
    const children = cleanAll(fragment, 'del').content
    return Fragment.from(mergeEnds(children, node => node.attrs.tc?.del).map(bare))
  }
  const bare = node => {
    if (node.isText || node.isTextblock || node.isInline) return node.attrs.tc ? retouch(node, null) : node
    return node.type.create({ ...node.attrs, ...(node.attrs.tc && { tc: null }) }, plain(node.content), node.marks)
  }
  return new Slice(plain(slice.content), slice.openStart, slice.openEnd)
}
