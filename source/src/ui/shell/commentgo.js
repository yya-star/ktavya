// @ts-check
// מעבר בין הערות המגיה: קפיצה להערה (גם כשהיא בתוך ביאור), וההערה הבאה או הקודמת לפי הסדר בחיבור.
import { TextSelection } from 'prosemirror-state'
import { docState } from '../../ctx/doc.js'
import { userPrefs } from '../../ctx/prefs.js'
import { services } from '../../ctx/services.js'
import { commentRanges, orderedComments } from '../../doc/comments.js'
import { closeNote, docPos, openNoteById } from '../../editor/notes.js'

function select(view, from, to) {
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, from, to)).scrollIntoView())
  view.focus()
}

/** הביאור שהמקום בתוכו, והמקום שבו התוכן שלו מתחיל */
function noteAround(doc, pos) {
  const $pos = doc.resolve(pos)
  for (let d = $pos.depth; d > 0; d--)
    if ($pos.node(d).type.name === 'note') return { id: $pos.node(d).attrs.id, start: $pos.start(d) }
  return null
}

/** @param {string} id */
export function goToComment(id) {
  const range = commentRanges(docState.view.state.doc).get(id)
  if (!range) return false
  goToRange(range.from, range.to)
  return true
}

/** בחירת קטע בחיבור, גם כשהוא בתוך ביאור @param {number} from @param {number} to */
export function goToRange(from, to) {
  if (['pages', 'notes'].includes(userPrefs.prefs.view)) services.ui.setView('write')
  const doc = docState.view.state.doc,
    note = noteAround(doc, from)
  if (docState.activeInner) closeNote(docState.activeInner)
  if (!note) {
    select(docState.view, from, to)
    return
  }
  openNoteById(note.id)
  // הביאור נפתח מיד או בסבב הבא (בתצוגת דפים), ומעביר את הסמן לסופו – בוחרים אחריו
  setTimeout(() => {
    const nv = docState.activeInner
    if (nv?.innerView && nv.node.attrs.id === note.id) select(nv.innerView, from - note.start, to - note.start)
  }, 30)
}

/** ההערה הבאה (1) או הקודמת (‎-1), ובסוף – מההתחלה @param {number} dir */
export function stepComment(dir) {
  const list = orderedComments(docState.view.state.doc, docState.meta).filter(x => x.range)
  if (!list.length) {
    services.toast('אין הערות מגיה בחיבור')
    return false
  }
  const view = docState.activeView()
  const { from, to } = view.state.selection
  const start = docPos(view, from),
    end = docPos(view, to)
  const next =
    dir > 0
      ? list.find(x => x.range.from >= end && x.range.from !== start) || list[0]
      : list.findLast(x => x.range.from < start) || list.at(-1)
  return goToComment(next.comment.id)
}
