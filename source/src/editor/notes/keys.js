// @ts-check
// ביאורים: Backspace ליד ציון, ו־Delete של אות שלמה עם ניקוד
import { docState } from '../../ctx/doc.js'
import { isSideHead } from '../../doc/notelook.js'

// כותרת צד לא נמחקת במחיקה רגילה ליד הציון שלה – רק ביאורים והערות
const isSide = n => isSideHead(docState.meta.systems.find(s => s.id === n.attrs.sys))

// ---------- Backspace ליד ציון ----------
// ברירת המחדל: מוחק את הביאור שלפני הסמן (ניתן לביטול). backspaceMarker: 'char' – את התו שלפני הציון
export function noteBackspace(state, dispatch, view) {
  const sel = state.selection
  if (!sel.empty) return false
  const $p = sel.$from
  const before = $p.nodeBefore
  const mode = docState.meta.settings.backspaceMarker
  if (before && before.type.name === 'note') {
    if (mode !== 'char' && !isSide(before)) {
      if (dispatch) {
        const tr = state.tr.delete(sel.from - before.nodeSize, sel.from)
        dispatch(tr)
      }
      return true
    }
    // ברירת מחדל: מחיקת התו שלפני הציון(ים)
    let p = sel.from
    let $q = state.doc.resolve(p)
    while ($q.nodeBefore && $q.nodeBefore.type.name === 'note') {
      p -= $q.nodeBefore.nodeSize
      $q = state.doc.resolve(p)
    }
    const b = $q.nodeBefore
    if (!b || !b.isText) return true
    const len = docState.meta.settings.graphemeDelete ? graphemeLength($q, true) : 1
    if (dispatch) dispatch(state.tr.delete(p - len, p))
    return true
  }
  if (docState.meta.settings.graphemeDelete && before && before.isText) {
    const len = graphemeLength($p, true)
    if (len > 1) {
      if (dispatch) dispatch(state.tr.delete(sel.from - len, sel.from).scrollIntoView())
      return true
    }
  }
  return false
}

// ---------- Delete לפני ציון ----------
// כמו Backspace בכיוון השני: הביאור שאחרי הסמן נמחק; כותרת צד (או backspaceMarker: 'char') – מדלגים עליה ומוחקים את התו שאחריה
export function noteDelete(state, dispatch) {
  const sel = state.selection
  if (!sel.empty) return false
  const after = sel.$from.nodeAfter
  if (!after || after.type.name !== 'note') return false
  if (docState.meta.settings.backspaceMarker !== 'char' && !isSide(after)) {
    if (dispatch) dispatch(state.tr.delete(sel.from, sel.from + after.nodeSize))
    return true
  }
  let p = sel.from
  let $q = state.doc.resolve(p)
  while ($q.nodeAfter && $q.nodeAfter.type.name === 'note') {
    p += $q.nodeAfter.nodeSize
    $q = state.doc.resolve(p)
  }
  const a = $q.nodeAfter
  if (!a || !a.isText) return true
  const len = graphemeLength($q, false)
  if (dispatch) dispatch(state.tr.delete(p, p + len))
  return true
}

// Delete קדימה – תמיד אות עם ניקודה
export function graphemeDelete(state, dispatch) {
  const sel = state.selection
  if (!sel.empty) return false
  const after = sel.$from.nodeAfter
  if (after && after.isText) {
    const len = graphemeLength(sel.$from, false)
    if (len > 1) {
      if (dispatch) dispatch(state.tr.delete(sel.from, sel.from + len))
      return true
    }
  }
  return false
}

let _seg = null
function segmenter() {
  if (_seg === null) {
    try {
      _seg = new Intl.Segmenter('he', { granularity: 'grapheme' })
    } catch (e) {
      _seg = false
    }
  }
  return _seg
}
// Formatting can split a Hebrew letter and its marks between consecutive text nodes.
// An inline object, note or hard break always ends the text run.
export function graphemeLength(pos, backward) {
  const seg = segmenter()
  let text = ''
  const parent = pos.parent
  const adjacent = backward ? pos.nodeBefore : pos.nodeAfter
  if (!adjacent?.isText) return 1
  text = adjacent.text
  let i = backward ? pos.index() - (pos.textOffset ? 1 : 2) : pos.index() + 1
  while (i >= 0 && i < parent.childCount) {
    const n = parent.child(i)
    if (!n.isText) break
    text = backward ? n.text + text : text + n.text
    i += backward ? -1 : 1
  }
  if (seg) return seg.segment(text).containing(backward ? text.length - 1 : 0)?.segment.length || 1
  const cluster = backward ? /\P{M}\p{M}*$/u : /^\P{M}\p{M}*/u
  return cluster.exec(text)?.[0].length || 1
}
