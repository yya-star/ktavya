// @ts-check
// ביאורים: Backspace ליד ציון, ו־Delete של אות שלמה עם ניקוד
import { docState } from '../../ctx/doc.js'

// כותרת צד לא נמחקת במחיקה רגילה ליד הציון שלה – רק ביאורים והערות
const isSide = n => docState.meta.systems.find(s => s.id === n.attrs.sys)?.role === 'side'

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
    const len = graphemeLenBefore(b.text, docState.meta.settings.graphemeDelete)
    if (dispatch) dispatch(state.tr.delete(p - len, p))
    return true
  }
  if (docState.meta.settings.graphemeDelete && before && before.isText) {
    const len = graphemeLenBefore(before.text, true)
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
  let len = 1
  const seg = segmenter()
  if (seg) {
    const it = seg.segment(a.text)[Symbol.iterator]().next()
    if (!it.done) len = it.value.segment.length
  }
  if (dispatch) dispatch(state.tr.delete(p, p + len))
  return true
}

// Delete קדימה – תמיד אות עם ניקודה
export function graphemeDelete(state, dispatch) {
  const sel = state.selection
  if (!sel.empty) return false
  const after = sel.$from.nodeAfter
  if (after && after.isText) {
    const seg = segmenter()
    let len = 1
    if (seg) {
      const it = seg.segment(after.text)[Symbol.iterator]().next()
      if (!it.done) len = it.value.segment.length
    }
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
function graphemeLenBefore(text, whole) {
  if (!whole) return 1
  const seg = segmenter()
  if (!seg) return 1
  let last = 1
  for (const s of seg.segment(text)) last = s.segment.length
  return last
}
