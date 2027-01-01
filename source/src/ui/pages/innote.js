// @ts-check
// פתיחת ביאור מתוך העמוד המעומד, והסמן במקום שלחצו בו
import { TextSelection } from 'prosemirror-state'
import { docState } from '../../ctx/doc.js'
import { openNoteById } from '../../editor/notes.js'

/** העורך של ההערה נפתח רגע אחרי הבחירה בה @param {string} id @param {number} offset */
export async function goInNote(id, offset) {
  const { tab } = docState
  if (!openNoteById(id)) return
  for (let turn = 0; turn < 20; turn++) {
    const { activeInner } = docState,
      inner = activeInner?.innerView
    if (docState.tab !== tab) return
    if (inner && !inner.isDestroyed && activeInner.node.attrs.id === id) {
      const { doc, tr } = inner.state
      inner.dispatch(
        tr.setSelection(TextSelection.near(doc.resolve(Math.min(offset, doc.content.size)))).scrollIntoView()
      )
      return inner.focus()
    }
    await new Promise(requestAnimationFrame)
  }
}
