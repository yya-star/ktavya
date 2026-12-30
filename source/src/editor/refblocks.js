// @ts-check
// איתור תוכן עניינים, רשימת איורים, מפתח או רשימת מקורות שכבר יש בחיבור, כדי לערוך אותו ולא להוסיף שני.
import { NodeSelection } from 'prosemirror-state'
import { docState } from '../ctx/doc.js'

/** הבלוק המסומן, ואם אין – הראשון בחיבור @param {string} type @param {(attrs: any) => boolean} [fits]
 * @returns {{ pos: number, node: any } | null} */
export function findBlock(type, fits = () => true) {
  const { doc, selection } = docState.view.state
  if (selection instanceof NodeSelection && selection.node.type.name === type && fits(selection.node.attrs))
    return { pos: selection.from, node: selection.node }
  /** @type {{ pos: number, node: any } | null} */
  let found = null
  doc.descendants((node, pos) => {
    if (!found && node.type.name === type && fits(node.attrs)) found = { pos, node }
    return !found && !node.isTextblock
  })
  return found
}
