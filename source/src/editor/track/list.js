// @ts-check
// רשימת השינויים לפי הסדר במסמך. קטעים צמודים של אותו מחבר ואותו סוג הם שינוי אחד, גם כשהם נמשכים על כמה פסקאות.
import { KINDS, changeOf, isWhole } from './marks.js'
import { hasChanges } from './resolve.js'
import { markText } from '../../doc/flatlist.js'

/** @typedef {{ kind: 'ins' | 'del', author: string, date: string, from: number, to: number, text: string }} Change */

const LABELS = {
  note: '[ביאור]',
  hard_break: '↵',
  image: '[תמונה]',
  inline_image: '[תמונה]',
  table: '[טבלה]',
  table_row: '[שורה בטבלה]',
  toc: '[תוכן העניינים]',
  index_block: '[מפתח]'
}
const nameOf = node =>
  node.isText
    ? node.text
    : node.type.name === 'list_mark'
      ? markText(node.attrs.li).trim() + ' '
      : LABELS[node.type.name] || (node.isInline ? node.textContent : '[מפריד או מעבר]')

/** @type {WeakMap<any, Change[]>} */
const cache = new WeakMap()
/** @param {import('prosemirror-model').Node} doc @returns {Change[]} */
export function changesIn(doc) {
  if (!hasChanges(doc)) return []
  const known = cache.get(doc)
  if (known) return known
  /** @type {Change[]} */
  const list = []
  // לכל סוג: השינוי האחרון, והמקום שבו המשך צמוד שלו צריך להתחיל. next – בתחילת הבלוק הבא
  /** @type {Record<string, { change: Change, at: number | 'next' } | null>} */
  const open = { ins: null, del: null }
  let added = false // בתוך ביאור או טבלה שכולם נוספו: ההוספות שבפנים הן חלק מאותו שינוי
  const add = (node, from, to, text, at) => {
    for (const kind of KINDS) {
      if (added && kind === 'ins') continue
      const stamp = changeOf(node, kind)
      if (!stamp) continue
      const last = open[kind]
      if (last && last.change.author === stamp.author && last.at === from) {
        last.change.to = to
        last.change.text += text
        last.at = at
      } else {
        const change = { kind, author: stamp.author, date: stamp.date, from, to, text }
        list.push(change)
        open[kind] = { change, at }
      }
    }
  }
  const startsAt = pos => {
    for (const kind of KINDS) if (open[kind]?.at === 'next') open[kind].at = pos
  }
  const inside = (node, pos) => {
    if (changeOf(node, 'del') || !hasChanges(node)) return
    const outer = added,
      { ins } = open,
      at = ins?.at
    added ||= !!changeOf(node, 'ins')
    walk(node, pos + 1)
    if (added && ins) ins.at = at // ההמשך הוא אחרי הבלוק, ולא בתוכו
    added = outer
  }
  const walk = (parent, start) =>
    parent.forEach((node, offset) => {
      const pos = start + offset,
        end = pos + node.nodeSize
      if (node.isInline) {
        add(node, pos, end, nameOf(node), end)
        if (!node.isText) inside(node, pos)
      } else if (isWhole(node)) {
        startsAt(pos)
        add(node, pos, end, nameOf(node) + ' ', 'next')
        inside(node, pos)
      } else {
        if (node.isTextblock) startsAt(pos + 1)
        walk(node, pos + 1)
        if (node.isTextblock) add(node, end - 1, end, ' ¶ ', 'next')
      }
    })
  walk(doc, 0)
  for (const change of list) change.text = change.text.trim() || change.text
  list.sort((a, b) => a.from - b.from || a.to - b.to)
  cache.set(doc, list)
  return list
}

/** השינוי שבמקום הזה: זה שהסמן בתוכו, ואחריו זה שהוא צמוד אליו
 * @param {Change[]} list @param {number} from @param {number} [to] */
export function changeAt(list, from, to = from) {
  if (to > from) return list.find(c => c.from < to && c.to > from) || null
  return (
    list.filter(c => c.from < from && c.to > from).at(-1) || list.find(c => c.from === from || c.to === from) || null
  )
}
