// @ts-check
// שינוי בהגדרות החיבור ובטקסט שלו בצעד אחד, כדי ש־Ctrl+Z יחזיר את שניהם יחד ולא יצורף לעריכה שלפניו
import { docState } from '../ctx/doc.js'
import { events } from '../ctx/events.js'
import { MetadataStep } from '../editor/metastep.js'

/** @param {(meta: any, tr: import('prosemirror-state').Transaction) => void} change @returns {boolean} האם השתנה משהו */
export function editDocument(change) {
  const { view, tab } = docState,
    { tr } = view.state,
    before = tab.metaSnapshot || JSON.stringify(tab.meta)
  change(tab.meta, tr)
  const after = JSON.stringify(tab.meta)
  if (after !== before) tr.step(/** @type {any} */ (new MetadataStep(before, after)))
  if (!tr.steps.length) return false
  view.dispatch(tr.setMeta('closeHistory$', true))
  events.emit('ribbon')
  return true
}
