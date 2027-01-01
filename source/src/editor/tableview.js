// @ts-check
// הטבלה בעורך: כמו בסכמה, ועם רוחב לכל עמודה כשבשורה הראשונה יש תא ממוזג (doc/tablesize.js)
import { DOMSerializer } from 'prosemirror-model'
import { columnGroup } from '../doc/tablesize.js'

export class TableView {
  /** @param {any} node */
  constructor(node) {
    const { dom, contentDOM } = DOMSerializer.renderSpec(document, node.type.spec.toDOM(node))
    this.dom = /** @type {HTMLElement} */ (dom)
    this.contentDOM = contentDOM
    this.node = node
    /** @type {Element | null} */
    this.columns = null
    this.showColumns()
  }
  showColumns() {
    const next = columnGroup(this.node)
    if (next?.outerHTML === this.columns?.outerHTML) return
    this.columns?.remove()
    this.columns = next
    if (next) this.dom.prepend(next)
  }
  /** @param {any} node */
  update(node) {
    if (!node.sameMarkup(this.node)) return false
    this.node = node
    this.showColumns()
    return true
  }
  /** @param {any} change */
  ignoreMutation(change) {
    return change.type !== 'selection' && !!this.columns?.contains(change.target)
  }
}
