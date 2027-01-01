// @ts-check
// סוגריים והערות: הפיכת סוגריים שבטקסט להערות ובחזרה, והקטנה או הגדלה של סוגריים. כל פעולה היא צעד ביטול אחד.
import { schema } from '../../doc/schema.js'
import { docState } from '../../ctx/doc.js'
import { newId } from '../../util.js'
import { BRACKETS, TextScanner } from '../textops.js'
import { inlineChange } from '../track/marks.js'
import { finalInline, finalText } from '../track/resolve.js'
import { markerPos, readyNoteType } from './create.js'
import { closeNote } from './view.js'

// צעד ביטול נפרד, גם כשהקלידו רגע קודם
export const ownStep = tr => tr.setMeta('closeHistory$', true)

/** @typedef {{ from?: number, to?: number }} Scope */

/** מה שעומד אחרי הערה בלי רווח לפניו */
export const AFTER_NOTE = /^[\s.,:;!?״"׳')\]}־–-]?$/

// הזוגות שאפשר להפוך להערות. סוגריים בתחילת פסקה הם בדרך כלל מספור, כמו (א), ולכן נשארים
function pairsToConvert(doc, kind, { from = 0, to = Infinity }) {
  const found = []
  for (const seg of TextScanner.segments(doc, false)) {
    const pairs = TextScanner.bracketPairs(seg, [kind]).sort((a, b) => a.open - b.open)
    let end = -1
    for (const { open, close } of pairs) {
      if (open < end) continue // סוגריים בתוך סוגריים עוברים עם החיצוניים
      const a = seg.posMap[open],
        b = seg.posMap[close]
      if (a < from || b >= to) continue
      end = close
      if (!seg.text.slice(open + 1, close).trim() || !seg.text.slice(0, open).trim()) continue
      const spaced = seg.text[open - 1] === ' ' && AFTER_NOTE.test(seg.text[close + 1] || '')
      found.push({ a, b, start: spaced ? seg.posMap[open - 1] : a })
    }
  }
  return found.sort((x, y) => x.a - y.a)
}

/** @param {any} doc @param {string} kind @param {Scope} [scope] */
export const countBrackets = (doc, kind, scope = {}) => pairsToConvert(doc, kind, scope).length

/** @param {string} kind @param {string} sysId @param {Scope} [scope] */
export function bracketsToNotes(kind, sysId, scope = {}) {
  if (docState.activeInner) closeNote(docState.activeInner)
  const view = docState.view,
    pairs = pairsToConvert(view.state.doc, kind, scope)
  if (!pairs.length) return 0
  readyNoteType(sysId)
  const { state } = view,
    before = docState.sys(sysId).markSide === 'before',
    tr = state.tr
  // מהסוף להתחלה, כדי שהמקומות שלפנינו לא יזוזו
  for (const { a, b, start } of pairs.reverse()) {
    const content = []
    for (const n of finalInline(state.doc.slice(a + 1, b).content.content))
      content.push(n.mark(schema.marks.scale.removeFromSet(n.marks)))
    tr.delete(start, b + 1)
    tr.insert(
      before ? markerPos(state, start, true) : start,
      schema.nodes.note.create({ id: newId('n'), sys: sysId }, content)
    )
  }
  view.dispatch(ownStep(tr))
  return pairs.length
}

function notesToConvert(doc, sysId, { from = 0, to = Infinity }) {
  const found = []
  doc.descendants((node, pos) => {
    if (node.type.name !== 'note') return true
    if (inlineChange(node, 'del')) return false
    const nested = node.content.content.some(n => n.type.name === 'note')
    if (node.attrs.sys === sysId && !nested && finalText(node).trim() && pos >= from && pos + node.nodeSize <= to)
      found.push({ node, pos })
    return false
  })
  return found
}

/** הערות ריקות והערות שיש בתוכן הערה לא נספרות: אין להן נוסח בסוגריים
 * @param {any} doc @param {string} sysId @param {Scope} [scope] */
export const countNotes = (doc, sysId, scope = {}) => notesToConvert(doc, sysId, scope).length

/** @param {string} kind @param {string} sysId @param {Scope} [scope] */
export function notesToBrackets(kind, sysId, scope = {}) {
  if (docState.activeInner) closeNote(docState.activeInner)
  const view = docState.view,
    { doc } = view.state,
    notes = notesToConvert(doc, sysId, scope),
    ids = new Set(notes.map(n => n.node.attrs.id)),
    [open, close] = BRACKETS[kind],
    tr = view.state.tr
  if (!notes.length) return 0
  doc.descendants((node, pos) => {
    for (const m of node.marks)
      if (m.type === schema.marks.anchor && ids.has(m.attrs.nid)) tr.removeMark(pos, pos + node.nodeSize, m)
  })
  for (const { node, pos } of notes.reverse()) {
    const $pos = doc.resolve(pos),
      prev = $pos.nodeBefore,
      next = doc.resolve(pos + node.nodeSize).nodeAfter,
      lead = !prev || /\s$/.test(prev.text || '') ? '' : ' ',
      trail = next?.isText && !AFTER_NOTE.test(next.text[0]) ? ' ' : ''
    tr.replaceWith(pos, pos + node.nodeSize, [
      schema.text(lead + open),
      ...finalInline(node.children),
      schema.text(close + trail)
    ])
  }
  view.dispatch(ownStep(tr))
  return notes.length
}

/** משנה את גודל הסוגריים ותוכנם ביחס לגודל שיש להם עכשיו
 * @param {string[]} kinds @param {number} step @param {Scope & { notes?: boolean }} [scope] */
export function scaleBrackets(kinds, step, scope = {}) {
  const view = docState.view,
    { doc, tr } = view.state,
    { ranges, count } = TextScanner.bracketRanges(doc, { kinds, what: 'all', notes: true, ...scope }),
    scale = schema.marks.scale,
    sizes = new Set()
  for (const [from, to] of ranges)
    doc.nodesBetween(from, to, (node, pos) => {
      if (!node.isText) return
      const now = scale.isInSet(node.marks)?.attrs.pct ?? 100,
        pct = Math.min(150, Math.max(50, now + step)),
        a = Math.max(from, pos),
        b = Math.min(to, pos + node.nodeSize)
      sizes.add(pct)
      if (pct === 100) tr.removeMark(a, b, scale)
      else tr.addMark(a, b, scale.create({ pct }))
    })
  if (tr.docChanged) view.dispatch(ownStep(tr))
  return { count, sizes: [...sizes] }
}
