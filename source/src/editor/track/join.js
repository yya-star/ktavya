// @ts-check
// סוף פסקה (¶) שיורד: הפסקה מתחברת לבאה אחריה, כמו ב־Word. פסקה ריקה יורדת, והבאה נשארת כמו שהיא.
import { Slice } from 'prosemirror-model'
import { ReplaceStep } from 'prosemirror-transform'
import { isWhole } from './marks.js'
import { mendSpans } from './rows.js'

/** אותו צומת עם שינוי אחר @param {any} node @param {import('./marks.js').BlockChange | null} tc */
export const retouch = (node, tc) => node.type.create({ ...node.attrs, tc }, node.content, node.marks)

/** רצף בלוקים, כשכל פסקה שהסוף שלה יורד מתחברת לבאה אחריה באותו רצף
 * @param {readonly any[]} nodes @param {(node: any) => any} gone */
export function mergeEnds(nodes, gone) {
  /** @type {any[]} */
  const out = []
  for (const node of nodes) {
    const last = out.at(-1)
    if (!last?.isTextblock || !node.isTextblock || !gone(last)) out.push(node)
    else if (!last.content.size && node.content.size) out[out.length - 1] = node
    else
      out[out.length - 1] = last.type.create(
        { ...last.attrs, tc: node.attrs.tc },
        last.content.append(node.content),
        last.marks
      )
  }
  return out
}

const CLOSED = new Set(['doc', 'note', 'table_cell', 'table_header', 'title_page'])

/** המקום של הפסקה שבאה מיד אחרי המקום הזה, גם מחוץ לרשימה; null כשיש ביניהן תמונה, טבלה או גבול של תא
 * @param {import('prosemirror-model').Node} doc @param {number} at */
function nextParagraph(doc, at) {
  let $at = doc.resolve(at)
  while (!$at.nodeAfter) {
    if (CLOSED.has($at.parent.type.name)) return null
    $at = doc.resolve($at.after())
  }
  let pos = $at.pos,
    node = $at.nodeAfter
  while (!node.isTextblock) {
    if (isWhole(node) || !node.firstChild || CLOSED.has(node.type.name)) return null
    pos++
    node = node.firstChild
  }
  return pos
}

const cut = (tr, from, to) => !tr.maybeStep(new ReplaceStep(from, to, Slice.empty)).failed

/** מוחק בלוק, יחד עם הפריט, הרשימה או דף השער שהיו נשארים ריקים @param {any} tr @param {number} pos */
export function removeBlock(tr, pos) {
  let $pos = tr.doc.resolve(pos)
  if ($pos.nodeAfter.type.name === 'table_row' && $pos.parent.childCount > 1) mendSpans(tr, pos)
  $pos = tr.doc.resolve(pos)
  while ($pos.depth && $pos.parent.childCount === 1 && !/^table_|^note$/.test($pos.parent.type.name))
    $pos = tr.doc.resolve($pos.before())
  return cut(tr, $pos.pos, $pos.pos + $pos.nodeAfter.nodeSize)
}

const isList = node => node.type.name === 'ordered_list' || node.type.name === 'bullet_list'

/** @param {any} tr @param {number} pos המקום של הפסקה שהסוף שלה יורד. מה שאי אפשר לחבר נשאר פסקה רגילה */
export function joinParagraph(tr, pos) {
  const { doc } = tr,
    node = doc.nodeAt(pos),
    end = pos + node.nodeSize,
    next = nextParagraph(doc, end),
    after = next == null ? null : doc.nodeAt(next),
    $pos = doc.resolve(pos),
    // הפסקה כולה ירדה, ולא רק הסוף שלה: אין מה לחבר
    alone = !!(node.attrs.tc?.del?.block || node.attrs.tc?.ins?.block),
    empty = !node.content.size && (alone || !after || after.content.size || after.type === node.type)
  // בין פריטים של אותה רשימה מתחברים גם הפריטים; פסקה ריקה במקום אחר פשוט יורדת
  const items = !alone && after && next !== end && isList($pos.node($pos.sharedDepth(next)))
  if (empty && !items && removeBlock(tr, pos)) return
  // פסקה שירדה כולה, ומחבר אחר הוסיף בה טקסט: הטקסט שלו נשאר פסקה לעצמו
  if (alone && !empty) return tr.setNodeAttribute(pos, 'tc', null)
  if (after) {
    const kept = empty ? after : node
    if (cut(tr, end - 1, next + 1)) {
      // פריט ברשימה מתחיל תמיד בפסקה, גם כשמה שנשאר בו הוא כותרת
      const $at = tr.doc.resolve(pos),
        fits = $at.parent.canReplaceWith($at.index(), $at.index() + 1, kept.type)
      return tr.setNodeMarkup(pos, fits ? kept.type : node.type, { ...kept.attrs, tc: after.attrs.tc })
    }
    // הפסקה הבאה ברשימה אחרת או מחוץ לה: התוכן שלה עובר לכאן
    if (removeBlock(tr, next)) {
      tr.insert(end - 1, after.content)
      return tr.setNodeAttribute(pos, 'tc', after.attrs.tc)
    }
  }
  tr.setNodeAttribute(pos, 'tc', null)
}
