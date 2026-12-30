// @ts-check
// הבסיס של חלונות תוכן העניינים, רשימת האיורים, המפתח ורשימת המקורות: עריכת בלוק שכבר קיים בחיבור, או הוספת חדש.
import { NodeSelection } from 'prosemirror-state'
import { docState } from '../../ctx/doc.js'
import { insertBlock } from '../../commands/breaks.js'
import { settleFields } from '../../doc/autofields.js'
import { schema } from '../../doc/schema.js'
import { el, newId } from '../../util.js'
import { dialog } from '../dom.js'

/** @param {string} type @param {{ pos: number, node: any } | null} at @param {string} title
 * @param {(st: Record<string, any>) => any[]} fields @param {{ start?: Record<string, any>, size?: string, check?: (st: any) => boolean }} [opts]
 * start – ערכים לבלוק חדש; check – false משאיר את החלון פתוח */
export function blockDialog(type, at, title, fields, { start = {}, size = '', check } = {}) {
  const view = docState.view,
    st = { ...schema.nodes[type].create().attrs, ...(at ? at.node.attrs : start) }
  const ok = () => {
    if (check && !check(st)) return false
    const attrs = { ...st, id: at ? at.node.attrs.id : newId() }
    if (at && view.state.doc.nodeAt(at.pos) === at.node) {
      const tr = view.state.tr.setNodeMarkup(at.pos, null, attrs)
      tr.setSelection(NodeSelection.create(tr.doc, at.pos))
      view.dispatch(settleFields(tr, docState.meta))
    } else insertBlock(schema.nodes[type].create(attrs), tr => settleFields(tr, docState.meta))
    view.focus()
  }
  return dialog({
    title: at ? title + ' – אפשרויות' : title,
    size: 'small ref-dialog ' + size,
    body: el('div', { class: 'frm' }, ...fields(st)),
    buttons: [{ label: at ? 'עדכון' : 'הוספה', cls: 'pri', click: ok }, { label: 'ביטול' }]
  })
}
/** שורת הסבר לכל הרוחב @param {string} text */
export const wideHint = text => el('div', { class: 'hint', style: { gridColumn: '1 / -1' } }, text)
