// @ts-check
// דף השער, כמו ב־Word: תמיד בראש החיבור, ואחד בלבד. דפי הקדשה, שער פנימי ועמוד ריק נוספים במקום הסמן (titlepage.js).
import { TextSelection } from 'prosemirror-state'
import { docState } from '../ctx/doc.js'
import { services } from '../ctx/services.js'
import { findCover } from '../doc/cover.js'
import { schema } from '../doc/schema.js'
import { icon } from '../ui/svgicon.js'
import { newId } from '../util.js'
import { closeNote } from '../editor/notes.js'
import { def } from './registry.js'
import { canWrite, commit } from './transaction.js'

function removeCover() {
  const view = docState.view
  if (!canWrite(view)) return false
  if (docState.activeInner) closeNote(docState.activeInner)
  const { state } = view,
    cover = findCover(state.doc, state.selection.$from)
  if (!cover) {
    services.toast('אין בחיבור דף שער')
    return false
  }
  const { tr } = state,
    end = cover.pos + cover.node.nodeSize
  // חיבור שיש בו רק שער נשאר עם פסקה ריקה
  if (state.doc.childCount === 1) tr.replaceWith(cover.pos, end, schema.nodes.paragraph.create({ id: newId() }))
  else tr.delete(cover.pos, end)
  return commit(view, tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(cover.pos, tr.doc.content.size)))))
}

def('cover_remove', 'הסרת דף השער', 'הוספה', removeCover, {
  icon: icon('<rect x="4.5" y="2.5" width="15" height="19" rx="1"/><path d="M9 9l6 6M15 9l-6 6"/>'),
  desc: 'מוחק את דף השער שבראש החיבור, או את השער שהסמן בתוכו'
})
