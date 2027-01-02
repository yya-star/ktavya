// @ts-check
// רשימות בתוך תא של טבלה ובתוך ביאור: קריאת השורות מהמצב, כתיבת הפריטים חזרה בצעד ביטול אחד, המקשים, והתוויות.
// החישוב עצמו – doc/flatrows.js. במסמך Word פסקאות ממוספרות אחרת (word/wordlists.js)
import { Plugin, TextSelection } from 'prosemirror-state'
import { Decoration, DecorationSet } from 'prosemirror-view'
import { schema } from '../doc/schema.js'
import { markText } from '../doc/flatlist.js'
import { cellLines, cellOf, isCell, noteLines } from '../doc/flatlines.js'
import { docState } from '../ctx/doc.js'
import { newId } from '../util.js'
import { nextItem, levelRows, resolveRows, unlistRows } from '../doc/flatrows.js'
import { carriedAttrs } from './paracarry.js'
import { simpleTextChange } from './plugins.js'

/** @typedef {import('../doc/flatlist.js').FlatItem} FlatItem */
/** @typedef {import('prosemirror-state').EditorState} EditorState */
/** @typedef {import('../doc/flatlines.js').Line} Line */

const { list_mark: mark, hard_break: lineBreak } = schema.nodes
const inNote = state => state.doc.type.name === 'note'

/** השורות שהסמן או הבחירה בהן, אם הם בתא או בביאור; null – במקום אחר @param {{ doc: any, selection: any }} state @returns {Line[] | null} */
export function flatLines(state) {
  if (docState.meta?.word) return null
  const { $from, $to, ranges } = state.selection,
    spans = /** @type {[number, number][]} */ (ranges.map(r => [r.$from.pos, r.$to.pos]))
  if (inNote(state)) return noteLines(state.doc, 0, spans)
  if (!cellOf(ranges[0].$from) && !cellOf($from)) return null
  if (ranges.length < 2 && !cellOf($to)) return null
  const lines = cellLines(state.doc, spans)
  return lines.some(l => l.on) ? lines : null
}

/** כותב את הפריטים שהשתנו, מהסוף להתחלה @param {any} tr @param {Line[]} lines @param {(FlatItem | null)[]} items */
export function writeItems(tr, lines, items) {
  for (let i = lines.length - 1; i >= 0; i--) {
    const { li, pos, node, scope } = lines[i],
      next = items[i]
    if (next === li) continue
    if (scope.type === schema.nodes.note && !next) tr.delete(pos, pos + 1)
    else if (node) tr.setNodeAttribute(pos, 'li', next)
    else tr.insert(pos, mark.create({ li: next }))
  }
  return tr
}
/** תוצאה של פעולה מ־doc/flatrows.js: טרנזקציה, או ההודעה שחזרה @param {any} tr @param {Line[]} lines
 * @param {(FlatItem | null)[] | string | null} items */
export const applied = (tr, lines, items) => (Array.isArray(items) ? labelled(writeItems(tr, lines, items)) : items)

// ---------- מקשים ----------
/** השורה שהסמן בה, כשהיא פריט @param {{ doc: any, selection: any }} at */
function currentLine(at) {
  const { empty, $from } = at.selection,
    lines = empty && (inNote(at) || $from.parent.attrs.li) ? flatLines(at) : null,
    i = lines ? lines.findIndex(l => l.on) : -1,
    line = lines?.[i]
  return lines && line?.li ? { lines, line, li: line.li, after: lines[i + 1] } : null
}

/** Enter בפריט פותח את הבא אחריו. פריט ריק יוצא מהרשימה: פנימי עולה רמה, וברמה הראשונה הוא נעשה שורה רגילה
 * @type {import('prosemirror-state').Command} */
export function flatEnter(state, dispatch) {
  const { tr } = state,
    chosen = state.selection,
    typing = state.storedMarks || chosen.$from.marks() // ההקלדה בפריט החדש ממשיכה באותו עיצוב
  if (!chosen.empty && !(chosen instanceof TextSelection)) return false
  if (!chosen.empty) tr.deleteSelection()
  const now = currentLine(tr)
  if (!now) return false
  const { $from } = tr.selection,
    { line, lines, after } = now,
    li = nextItem(now.li),
    par = $from.parent
  const empty = inNote(state) ? (after ? after.pos - 1 : tr.doc.content.size) === line.pos + 1 : !par.content.size
  if (empty) writeItems(tr, lines, levelRows(lines, -1) || [])
  else if (inNote(state)) {
    const at = Math.max($from.pos, line.pos + 1)
    tr.insert(at, [lineBreak.create(null, null, typing), mark.create({ li }, null, typing)])
    tr.setSelection(TextSelection.create(tr.doc, at + 2))
  } else {
    const whole = $from.parentOffset === par.content.size,
      attrs = whole ? carriedAttrs(par) : { ...par.attrs, id: newId(), dropcap: null, cap: null, breakBefore: null }
    tr.split($from.pos, 1, [{ type: par.type, attrs: { ...attrs, li } }])
  }
  if (dispatch) dispatch(labelled(tr).scrollIntoView())
  return true
}
/** Backspace בתחילת פריט מוריד את המספר @type {import('prosemirror-state').Command} */
export function flatBackspace(state, dispatch) {
  const now = currentLine(state)
  if (!now || state.selection.from > now.line.pos + 1) return false
  if (dispatch) dispatch(applied(state.tr, now.lines, unlistRows(now.lines)).scrollIntoView())
  return true
}
/** Enter בביאור: שורה חדשה, ובתוך רשימה – פריט חדש @param {EditorState} state @param {any} dispatch */
export function noteEnter(state, dispatch) {
  if (!flatEnter(state, dispatch)) dispatch(state.tr.replaceSelectionWith(lineBreak.create()).scrollIntoView())
  return true
}

/** Shift+Enter בביאור: שורה בלי מספר משלה, והפריטים שאחריה ממשיכים את המספור @param {EditorState} state @param {any} dispatch */
export function noteBreak(state, dispatch) {
  const tr = state.tr.replaceSelectionWith(lineBreak.create()),
    lines = flatLines(tr),
    at = lines ? lines.findIndex(l => l.on) : 0,
    above = lines?.[at - 1]?.li
  if (lines && above && !lines[at].li) {
    const rows = lines.map((line, i) => (i === at ? { ...line, li: nextItem(above) } : line))
    writeItems(tr, lines, unlistRows(rows))
  }
  dispatch(labelled(tr).scrollIntoView())
  return true
}

/** שורה חדשה וריקה בסוף ביאור. ProseMirror מוסיף את ה־br שמחזיק שורה כזאת רק בפסקאות, ובלעדיו הסמן נשאר בשורה
 * שמעליה וההקלדה נכנסת לשם. לכל עורך של ביאור */
export const noteLinePlugin = new Plugin({
  props: {
    decorations: ({ doc }) =>
      doc.lastChild?.type === lineBreak
        ? DecorationSet.create(doc, [
            Decoration.widget(doc.content.size, () => document.createElement('br'), { side: 1 })
          ])
        : null,
    handleTextInput(view, from, to, text) {
      const { doc, tr } = view.state
      if (from !== to || to < doc.content.size || doc.lastChild?.type !== lineBreak) return false
      view.dispatch(tr.insertText(text).scrollIntoView())
      return true
    }
  }
})

// ---------- תוויות ----------
/** התוויות שהשתנו נכתבות בפריטים @param {any} tr @param {Line[]} lines */
function relabel(tr, lines) {
  const all = resolveRows(lines)
  lines.forEach(({ li, pos }, i) => {
    const { label } = all[i] || {}
    if (li && label !== li.label) tr.setNodeAttribute(pos, 'li', { ...li, label })
  })
  return tr
}
/** בעורך של ביאור התוויות נכתבות באותה פעולה, כדי שהעדכון שחוזר מהחיבור לא יזיז את הבחירה @param {any} tr */
const labelled = tr => (inNote(tr) ? relabel(tr, noteLines(tr.doc)) : tr)
/** @param {any} doc @param {(note: any, pos: number) => void} visit */
const eachMarkedNote = (doc, visit) =>
  doc.descendants((node, pos) => {
    if (node.type === schema.nodes.note && node.children.some(c => c.type === mark)) visit(node, pos)
  })

/** מה שאינו במקום של פריט: פסקה שיצאה מהטבלה, וסימן שאינו בתחילת שורה של ביאור (שורות שחוברו). סימן שיצא מהביאור
 * אל הטקסט (המרה של ביאורים לסוגריים) נעשה טקסט @param {any} tr */
function dropStray(tr) {
  /** @type {{ pos: number, node: any, out: boolean }[]} */
  const marks = []
  tr.doc.descendants((node, pos, parent, index) => {
    if (node.attrs.li && node.isTextblock && !isCell(parent)) tr.setNodeAttribute(pos, 'li', null)
    else if (node.type === mark) {
      const out = parent.type !== schema.nodes.note
      if (out || (index && parent.child(index - 1).type !== lineBreak)) marks.push({ pos, node, out })
    }
  })
  for (const { pos, node, out } of marks.reverse()) {
    if (out) tr.replaceWith(pos, pos + 1, schema.text(markText(node.attrs.li).trim() + ' ', node.marks))
    else tr.delete(pos, pos + 1)
  }
}
/** טקסט שהוקלד לפני הסימן של השורה: הסימן חוזר לתחילתה @param {any} tr @param {readonly any[]} trs */
function keepFirst(tr, trs) {
  for (const { steps, mapping } of trs)
    for (const [i, { from, to, slice }] of steps.entries()) {
      const at = mapping.slice(i).map(to, 1),
        $at = tr.doc.resolve(Math.min(at, tr.doc.content.size))
      if (from == null || !slice?.size || $at.nodeAfter?.type !== mark || !$at.nodeBefore?.isText) continue
      const { nodeAfter } = $at,
        start = noteLines($at.parent, $at.start(), [[at, at]]).find(l => l.on)?.pos ?? at
      return tr.delete(at, at + 1).insert(start, nodeAfter)
    }
}
export const flatListPlugin = new Plugin({
  appendTransaction(trs, _old, state) {
    if (docState.meta?.word || !trs.some(t => t.docChanged)) return null
    const { tr } = state
    if (trs.every(t => !t.docChanged || simpleTextChange(t))) keepFirst(tr, trs)
    else {
      dropStray(tr)
      relabel(tr, cellLines(tr.doc))
      eachMarkedNote(tr.doc, (node, pos) => relabel(tr, noteLines(node, pos + 1)))
    }
    return tr.docChanged ? tr : null
  }
})
