// @ts-check
// מעבר למקום בחיבור בלי לעזוב את התצוגה: בחלון הכתיבה הסמן עובר והמקום נגלל לאמצע, ובעימוד הספר מוצג העמוד שלו
import { TextSelection } from 'prosemirror-state'
import { docState } from '../../ctx/doc.js'
import { userPrefs } from '../../ctx/prefs.js'
import { services } from '../../ctx/services.js'
import { closeNote } from '../../editor/notes.js'
import { bookPageAt } from './pagenow.js'

/** @param {number} pos @param {{ focus?: boolean, block?: ScrollLogicalPosition }} [how] */
export function revealPos(pos, { focus = true, block = 'center' } = {}) {
  if (docState.activeInner) closeNote(docState.activeInner)
  const view = docState.view,
    { doc } = view.state,
    at = Math.max(0, Math.min(pos, doc.content.size)),
    result = userPrefs.prefs.view === 'pages' ? services.pv.state.result : null,
    page = result ? bookPageAt(result, at) : -1
  if (page < 0 && !['write', 'split'].includes(userPrefs.prefs.view)) services.ui.setView('write')
  view.dispatch(view.state.tr.setSelection(TextSelection.near(doc.resolve(at))))
  if (page >= 0) return services.pv.gotoPage(page)
  if (focus) view.focus()
  services.pageWrite?.near.reveal(view.state.selection.from)
  const { node, offset } = view.domAtPos(view.state.selection.from),
    dom = node.nodeType === 1 ? node.childNodes[offset] || node : node.parentElement
  ;(dom instanceof Element ? dom : dom?.parentElement)?.scrollIntoView({ block })
}
