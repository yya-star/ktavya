// @ts-check
// הערות שוליים והערות סוף: החלון, המרה של כולן מסוג לסוג, וסימן משלה להערה אחת.
import { NodeSelection } from 'prosemirror-state'
import { docState } from '../ctx/doc.js'
import { services } from '../ctx/services.js'
import { schema } from '../doc/schema.js'
import { allNotes, closeNote, findNote } from '../editor/notes.js'
import { REF_ICONS } from '../ui/reficons.js'
import { def } from './registry.js'
import { canWrite } from './transaction.js'

/** @param {'foot' | 'end'} role */
export const systemByRole = role => docState.meta.systems.find(s => s.role === role)

/** @param {string} from @param {string} to מזהי הסוגים @returns {number} כמה הומרו */
export function convertNotes(from, to) {
  const view = docState.view
  if (docState.activeInner) closeNote(docState.activeInner)
  // גם הסגנונות של מסמך Word שנספרים יחד עם הסוג
  const ids = docState.meta.systems.filter(s => s.id === from || s.series === from).map(s => s.id),
    list = allNotes(view.state.doc).filter(n => ids.includes(n.sys)),
    { tr } = view.state
  if (!list.length) return 0
  for (const { pos } of list) tr.setNodeAttribute(pos, 'sys', to)
  view.dispatch(tr.setMeta('closeHistory$', true))
  return list.length
}

/** @param {number} n @param {string} name */
export const movedText = (n, name) => (n === 1 ? 'הערה אחת עברה' : n + ' הערות עברו') + ` אל "${name}".`

const convertAll = (from, to) => () => {
  if (!canWrite(docState.view)) return false
  const a = systemByRole(from),
    b = systemByRole(to)
  if (!a || !b) return false
  const n = convertNotes(a.id, b.id)
  services.toast(n ? movedText(n, b.name) : `אין בחיבור ${a.name}.`)
  return n > 0
}

/** ההערה שהסמן בה, או שהציון שלה מסומן */
export function currentNote() {
  if (docState.activeInner) return docState.activeInner.node.attrs.id
  const { selection } = docState.view.state
  if (selection instanceof NodeSelection && selection.node.type === schema.nodes.note) return selection.node.attrs.id
  return null
}
/** @param {string} id @param {string | null} mark */
export function setNoteMark(id, mark) {
  const view = docState.view,
    at = findNote(view.state.doc, id)
  if (!at) return false
  view.dispatch(view.state.tr.setNodeAttribute(at.pos, 'mark', mark?.trim().slice(0, 10) || null))
  return true
}

const GROUP = 'הערות'
def(
  'footnote_dialog',
  'הערות שוליים והערות סוף…',
  GROUP,
  () => {
    if (!canWrite(docState.view)) return false
    import('../ui/dialogs/footnotes.js').then(m => m.footnotesDialog())
    return true
  },
  {
    icon: REF_ICONS.noteformat,
    short: 'מספור ומיקום',
    desc: 'צורת המספר, מאיזה מספר מתחילים, מתי מתחילים מחדש, והמקום של ההערות'
  }
)
def('notes_to_end', 'המרת כל הערות השוליים להערות סוף', GROUP, convertAll('foot', 'end'), {
  icon: REF_ICONS.convert,
  short: 'שוליים ← סוף'
})
def('notes_to_foot', 'המרת כל הערות הסוף להערות שוליים', GROUP, convertAll('end', 'foot'), {
  icon: REF_ICONS.convert,
  short: 'סוף ← שוליים'
})
def(
  'note_mark',
  'סימן משלה להערה…',
  GROUP,
  () => {
    const id = currentNote()
    if (!id || !canWrite(docState.view)) {
      services.toast('הציבו את הסמן בתוך ההערה, או סמנו את הציון שלה.')
      return false
    }
    import('../ui/dialogs/footnotes.js').then(m => m.noteMarkDialog(id))
    return true
  },
  { icon: REF_ICONS.notemark, desc: 'סימן כמו * או † במקום המספר, להערה אחת. היא לא נספרת' }
)
