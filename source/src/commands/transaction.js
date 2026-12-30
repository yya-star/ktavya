// לפני כתיבה: האם מותר לשנות את החיבור, והאם הבחירה עדיין כמו שהייתה כשהחלון נפתח; והחלת השינוי עצמו
import { docState } from '../ctx/doc.js'
import { V } from './registry.js'

// A dialog may outlive its original document or switch from a note to the body.
export function canWrite(view) {
  return !!view && !view.isDestroyed && view.editable && !docState.meta.leaflet
}
export function stillSelected(view, state) {
  return canWrite(view) && V() === view && view.state.doc === state.doc && view.state.selection.eq(state.selection)
}
export function commit(view, tr) {
  view.dispatch(tr.scrollIntoView())
  view.focus()
  return true
}
