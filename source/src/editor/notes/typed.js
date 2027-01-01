// @ts-check
// סימנים ורשימה שהוקלדו ביד, כמו (א) בטקסט ו"(א) …" בסוף, הופכים להערות. ההתאמה עצמה ב־shared/typednotes.js
import { Fragment } from 'prosemirror-model'
import { docState } from '../../ctx/doc.js'
import { LISTS, listLabels } from '../../doc/listlabels.js'
import { schema } from '../../doc/schema.js'
import { textStyleOf } from '../../doc/textstyles.js'
import { findTyped } from '../../shared/typednotes.js'
import { newId } from '../../util.js'
import { AFTER_NOTE, ownStep } from './brackets.js'
import { markerPos, readyNoteType } from './create.js'
import { closeNote } from './view.js'

const OBJECT = '\ufffc'

/** @typedef {import('../../shared/typednotes.js').TypedBlock & { node: any, pos: number, at: number[], spans: [number, number, string][] }} Block
 * pos – המקום שלפני הפסקה; at – המקום של כל תו; spans – הקטעים שבסגנון טקסט */

/** @param {any} node @param {number} pos @param {Partial<Block>} [more] @returns {Block} */
function blockOf(node, pos, more) {
  let text = ''
  const at = [],
    /** @type {[number, number][]} */
    raised = [],
    /** @type {[number, number, string][]} */
    spans = []
  node.forEach((child, off) => {
    const has = name => child.marks.some(m => m.type.name === name),
      from = text.length
    // מה שנמחק במעקב אחר שינויים כבר אינו חלק מהטקסט
    if (child.isText) text += has('del') ? OBJECT.repeat(child.text.length) : child.text
    else text += child.type.name === 'hard_break' ? '\n' : OBJECT
    for (let i = from; i < text.length; i++) at.push(pos + 1 + off + i - from)
    if (child.isText && has('sup')) {
      const last = raised.at(-1)
      if (last && last[1] === from) last[1] = text.length
      else raised.push([from, text.length])
    }
    const named = child.isText && textStyleOf(child.marks)
    if (named) {
      const last = spans.at(-1)
      if (last && last[1] === from && last[2] === named) last[1] = text.length
      else spans.push([from, text.length, named])
    }
  })
  at.push(pos + 1 + node.content.size)
  return { node, pos, at, text, raised, spans, ...more }
}

/** כל הפסקאות לפי הסדר. level גם לפסקה שאינה יכולה להיות הערה ברשימה: בטבלה, ובפריט שיש בו רשימה פנימית
 * @param {any} doc @returns {Block[]} */
export function blocksOf(doc) {
  const labels = new Map(listLabels(doc).map(x => [x.pos, x.label])),
    /** @type {Block[]} */
    out = []
  /** @param {any} node @param {number} pos */
  const walk = (node, pos) => {
    const label = labels.get(pos),
      item = label != null && node.content.content.every(n => n.type.name === 'paragraph')
    if (node.isTextblock) out.push(blockOf(node, pos, { level: 1 }))
    else
      node.forEach((child, off, n) => {
        const at = pos + 1 + off
        if (item) out.push(blockOf(child, at, { unit: pos, ...(n ? { level: 1 } : { label }) }))
        else walk(child, at)
      })
  }
  doc.forEach((node, pos) => {
    if (node.type.name === 'paragraph') out.push(blockOf(node, pos))
    else if (LISTS.has(node.type.name)) node.forEach((item, off) => walk(item, pos + 1 + off))
    else walk(node, pos)
  })
  return out
}

/** יש בפסקה הערה @param {Block} block */
export const inner = block => block.node.content.content.some(n => n.type.name === 'note')

/** @returns {{ doc: any, blocks: Block[], items: any[], marks: any[], pairs: any[], blocked: any[] } | null}
 *   blocked – הערות שיש בהן כבר הערה, ולכן הן נשארות ברשימה */
export function typedNotes(doc = docState.view.state.doc) {
  const blocks = blocksOf(doc),
    found = findTyped(blocks)
  if (!found) return null
  const full = pair => pair.item.paras.some(i => inner(blocks[i]))
  return { doc, blocks, ...found, pairs: found.pairs.filter(p => !full(p)), blocked: found.pairs.filter(full) }
}

/** צעד ביטול אחד @param {NonNullable<ReturnType<typeof typedNotes>>} found @param {any[]} pairs אלה שעוברים @param {string} sysId */
export function typedToNotes({ doc, blocks, marks }, pairs, sysId) {
  if (docState.activeInner) closeNote(docState.activeInner)
  const view = docState.view
  if (!pairs.length || view.state.doc !== doc) return 0
  readyNoteType(sysId)
  const { state } = view,
    early = docState.sys(sysId).markSide === 'before',
    tr = state.tr,
    /** @type {{ from: number, to: number, put?: number, node?: any }[]} */
    edits = [],
    /** @type {Set<number>} */
    units = new Set()
  for (const { item, mark } of pairs) {
    const content = item.paras.flatMap((i, n) => {
      const { node, at, pos } = blocks[i],
        text = n ? node.content : node.content.cut(at[item.from] - pos - 1)
      return [...(n ? [schema.nodes.hard_break.create()] : []), ...text.content]
    })
    const b = blocks[mark.index],
      spaced = b.text[mark.from - 1] === ' ' && AFTER_NOTE.test(b.text[mark.to] || ''),
      from = b.at[mark.from - (spaced ? 1 : 0)],
      // מספר עילי צמוד נראה כחלק מהמילה, והציון לא עובר את הסימן שלפניו
      last = Math.max(0, ...marks.filter(m => m.index === mark.index && m.to <= mark.from).map(m => m.to)),
      least = last ? b.at[last - 1] + 1 : 0
    edits.push({
      from,
      to: b.at[mark.to - 1] + 1,
      put: early ? Math.max(least, markerPos(state, from, true)) : from,
      node: schema.nodes.note.create({ id: newId('n'), sys: sysId }, Fragment.fromArray(content))
    })
    for (const i of item.paras) {
      const { unit, pos, node } = blocks[i]
      if (unit == null) edits.push({ from: pos, to: pos + node.nodeSize })
      else units.add(unit)
    }
  }
  // רשימה שכל הפריטים שלה עברו יורדת כולה
  doc.forEach((list, pos) => {
    if (!LISTS.has(list.type.name)) return
    const mine = []
    list.forEach((item, off) => {
      if (units.has(pos + 1 + off)) mine.push({ from: pos + 1 + off, to: pos + 1 + off + item.nodeSize })
    })
    if (mine.length && mine.length === list.childCount) edits.push({ from: pos, to: pos + list.nodeSize })
    else edits.push(...mine)
  })
  // מהסוף להתחלה, כדי שהמקומות שלפנינו לא יזוזו
  for (const { from, to, put, node } of edits.sort((a, b) => b.from - a.from)) {
    tr.delete(from, to)
    if (node) tr.insert(put ?? from, node)
  }
  view.dispatch(ownStep(tr))
  return pairs.length
}
