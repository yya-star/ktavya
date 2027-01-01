// @ts-check
// ספירת מילים, תווים ופסקאות בגוף ובביאורים, לכל החיבור או לקטע המסומן.
// הספירה של פסקה נשמרת לפי הצומת שלה: אחרי הקלדה נספרת מחדש רק הפסקה שהשתנתה, גם בחיבור גדול.
import { resolvedDoc } from '../editor/track/resolve.js'
import { headingTree } from './headingtree.js'

/** chars – כולל רווחים; bare – בלי רווחים; paras – פסקאות שיש בהן טקסט; notes – כמה ביאורים (בסיכום של ביאורים)
 * @typedef {{ words: number, chars: number, bare: number, paras: number, notes: number }} Tally */
/** @typedef {{ body: Tally, systems: Map<string, Tally> }} Count הגוף, וכל סוג ביאור בנפרד */
/** @typedef {import('prosemirror-model').Node} PMNode */

/** @returns {Tally} */
const empty = () => ({ words: 0, chars: 0, bare: 0, paras: 0, notes: 0 })
/** @param {Tally} into @param {Tally} more */
function add(into, more) {
  into.words += more.words
  into.chars += more.chars
  into.bare += more.bare
  into.paras += more.paras
  into.notes += more.notes
}

/** @param {string} text @returns {Tally} */
function tally(text) {
  const bare = text.replace(/\s/g, '').length
  return { words: (text.match(/\S+/g) || []).length, chars: text.length, bare, paras: bare ? 1 : 0, notes: 0 }
}

/** הטקסט של פסקה או ביאור, בלי הביאורים שבתוכו: ציון של ביאור לא חוצה מילה, וכל צומת אחר מפריד בין מילים
 * @param {PMNode} node @param {(note: PMNode) => void} onNote */
function ownText(node, onNote) {
  let text = ''
  node.forEach(child => {
    if (child.isText) text += child.text
    else if (child.type.name === 'note') onNote(child)
    else text += ' '
  })
  return text
}

/** @type {WeakMap<PMNode, Count>} */
const known = new WeakMap()

/** @param {PMNode} block פסקה, כותרת או ביאור @returns {Count} */
function countBlock(block) {
  const done = known.get(block)
  if (done) return done
  /** @type {Map<string, Tally>} */
  const systems = new Map()
  const note = node => {
    const sum = systems.get(node.attrs.sys) || empty()
    add(sum, tally(ownText(node, note)))
    sum.notes++
    systems.set(node.attrs.sys, sum)
  }
  const out = { body: tally(ownText(block, note)), systems }
  known.set(block, out)
  return out
}

/** @param {Count} into @param {Count} more */
function merge(into, more) {
  add(into.body, more.body)
  for (const [sys, sum] of more.systems) {
    const mine = into.systems.get(sys) || empty()
    add(mine, sum)
    into.systems.set(sys, mine)
  }
}

/** @param {PMNode} doc @returns {Count} בלי מה שנמחק במעקב */
export function countDoc(doc) {
  const out = { body: empty(), systems: new Map() }
  resolvedDoc(doc).descendants(node => {
    if (!node.isTextblock) return true
    merge(out, countBlock(node))
    return false
  })
  return out
}

/** הספירה לפי פרק: כל כותרת עד הרמה upTo פותחת פרק, וכותרת נמוכה ממנה נספרת בתוכו. כל פסקה נספרת בפרק אחד בלבד, ולכן
 * סכום הפרקים שווה ל־countDoc. heading: null – מה שלפני הכותרת הראשונה, רק כשיש שם טקסט
 * @param {PMNode} doc @param {number} upTo @returns {Array<{ heading: import('./headingtree.js').Heading | null, count: Count }>} */
export function countChapters(doc, upTo) {
  const final = resolvedDoc(doc),
    heads = headingTree(final).filter(h => h.level <= upTo)
  const ends = [...heads.map(h => h.pos), final.content.size]
  const out = [null, ...heads].map((heading, i) => {
    const count = { body: empty(), systems: new Map() }
    final.nodesBetween(heading?.pos ?? 0, ends[i], node => {
      if (!node.isTextblock) return true
      merge(count, countBlock(node))
      return false
    })
    return { heading, count }
  })
  return total(out[0].count).chars ? out : out.slice(1)
}

/** הטקסט המסומן: כל הטווחים (גם תאים בטבלה ובחירה מרובה). בתוך ביאור – הטקסט שלו הוא "הגוף"
 * @param {{ doc: PMNode, selection: import('prosemirror-state').Selection }} state @returns {Count | null} */
export function countSelection({ doc, selection }) {
  if (selection.empty) return null
  const out = { body: empty(), systems: new Map() }
  for (const { $from, $to } of selection.ranges) {
    if (doc.inlineContent) {
      merge(out, countBlock(doc.cut($from.pos, $to.pos)))
      continue
    }
    doc.nodesBetween($from.pos, $to.pos, (node, pos) => {
      if (!node.isTextblock) return true
      const from = Math.max(0, $from.pos - pos - 1),
        to = Math.min(node.content.size, $to.pos - pos - 1)
      if (to > from) merge(out, countBlock(from || to < node.content.size ? node.cut(from, to) : node))
      return false
    })
  }
  return out
}

/** הסכום, עם הביאורים או בלעדיהם @param {Count} count @param {boolean} [withNotes] @returns {Tally} */
export function total({ body, systems }, withNotes = true) {
  const out = { ...body }
  if (withNotes) for (const sum of systems.values()) add(out, sum)
  return out
}
