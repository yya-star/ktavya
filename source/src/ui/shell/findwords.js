// @ts-check
// חיפוש כמו ב־Word בחיבור של רושם: החיבור כטקסט רציף, והתוצאות כטווחים במסמך. ההתאמה עצמה משותפת (shared/findtext.js).
import * as text from '../../shared/findtext.js'
import { inlineChange } from '../../editor/track/marks.js'

// התווים שמייצגים צמתים בטקסט הרציף
const NOTE = '\ufffc',
  FIELD = '\ue001',
  GRAPHIC = '\ue002'
const CHARS = { note: NOTE, field: FIELD, graphic: GRAPHIC }

const BREAKS = { page_break: '\f', column_break: '\u000b', section_break: '\u001d' }
const OBJECTS = {
  image: GRAPHIC,
  word_object: GRAPHIC,
  xref: FIELD,
  index_entry: FIELD,
  toc: FIELD,
  index_block: FIELD
}

/** @typedef {{ text: string, start: number[], end: number[], nid: string | null, brk?: boolean }} Run */

/** פסקאות סמוכות באותו מיכל כטקסט אחד; כל ביאור לעצמו. לכל תו – הטווח שלו במסמך
 * @param {any} doc @param {boolean} withNotes @returns {Run[]} */
export function wordRuns(doc, withNotes) {
  const out = []
  /** @returns {Run} */
  const fresh = nid => ({ text: '', start: [], end: [], nid })
  const put = (run, ch, a, b) => {
    run.text += ch
    run.start.push(a)
    run.end.push(b)
  }
  const inline = (node, pos, run) => {
    node.forEach((c, off) => {
      const p = pos + 1 + off
      if (inlineChange(c, 'del')) return // נמחק במעקב
      if (c.isText) for (let i = 0; i < c.text.length; i++) put(run, c.text[i], p + i, p + i + 1)
      else if (c.type.name === 'hard_break') put(run, '\n', p, p + 1)
      else if (c.type.name === 'note') {
        put(run, NOTE, p, p + c.nodeSize)
        if (!withNotes) return
        const own = fresh(c.attrs.id)
        inline(c, p, own)
        if (own.text) out.push(own)
      } else put(run, OBJECTS[c.type.name] || NOTE, p, p + c.nodeSize)
    })
  }
  const blocks = (node, pos) => {
    let cur = null,
      prevEnd = 0
    node.forEach((child, off) => {
      const p = pos + 1 + off
      const single = BREAKS[child.type.name] || (child.isLeaf && OBJECTS[child.type.name])
      if (single) {
        cur ??= fresh(null)
        put(cur, single, p, p + child.nodeSize)
        cur.brk = true
      } else if (child.isTextblock) {
        // אחרי מעבר אין גם סוף פסקה: המעבר עצמו מפריד
        if (cur?.brk) cur.brk = false
        else if (cur) put(cur, '\r', prevEnd, p + 1)
        cur ??= fresh(null)
        inline(child, p, cur)
        prevEnd = p + child.nodeSize - 1
      } else {
        if (cur) out.push(cur)
        cur = null
        if (!child.isLeaf) blocks(child, p)
      }
    })
    if (cur) out.push(cur)
  }
  blocks(doc, -1)
  return out
}

const show = t =>
  t
    .replace(/\ufffc/g, '*')
    .replace(/\ue001/g, '[שדה]')
    .replace(/\ue002/g, '[תמונה]')
    .replace(/\r/g, ' ¶ ')
    .replace(/\n/g, ' ↵ ')
    .replace(/\f/g, ' ⤓ מעבר עמוד ')
    .replace(/\u000b/g, ' ⤓ מעבר טור ')
    .replace(/\u001d/g, ' ⤓ מעבר מקטע ')

/** האם השאילתה צריכה את החיפוש הזה, ולא את החיפוש הפשוט */
export const needsWords = (q, o) =>
  !!o.full && !o.regex && (o.wild || o.forms || o.sounds || o.space || q === '^a' || text.hasCode(q, CHARS))

// הערות מגיה הן סימון על הטקסט, לא תו
function commentHits(doc) {
  const byId = new Map()
  doc.descendants((node, pos) => {
    if (!node.isText) return
    for (const m of node.marks)
      if (m.type.name === 'comment') {
        const h = byId.get(m.attrs.id)
        if (h) {
          h.to = pos + node.nodeSize
          h.match += node.text
        } else byId.set(m.attrs.id, { from: pos, to: pos + node.nodeSize, match: node.text })
      }
  })
  return [...byId.values()].map(h => ({ ...h, nid: noteAt(doc, h.from), pre: '', post: '', mark: true }))
}
function noteAt(doc, pos) {
  const $p = doc.resolve(pos)
  for (let d = $p.depth; d > 0; d--) if ($p.node(d).type.name === 'note') return $p.node(d).attrs.id
  return null
}

/** הסבר לתבנית שגויה, או '' */
export const patternProblem = (q, o) => (!o.full || o.regex ? '' : text.patternProblem(q, o, CHARS))

/** @param {any} doc @param {string} q @param {any} opts */
export function wordSearch(doc, q, opts) {
  if (q === '^a') return commentHits(doc)
  const find = text.textFinder(q, opts, CHARS)
  if (!find) return []
  const hits = []
  for (const s of wordRuns(doc, opts.notes)) {
    const at = ([i, j]) => {
      if (i < j) return [s.start[i], s.end[j - 1]]
      const p = i < s.text.length ? s.start[i] : s.end[i - 1]
      return [p, p]
    }
    for (const { from: i, to: j, groups } of find(s.text)) {
      const [from, to] = at([i, j])
      hits.push({
        from,
        to,
        nid: s.nid,
        groups: groups?.map(g => g && at(g)),
        pre: show(s.text.slice(Math.max(0, i - 25), i)),
        match: show(s.text.slice(i, Math.min(j, i + 200))),
        post: show(s.text.slice(j, j + 25))
      })
    }
  }
  return hits
}
