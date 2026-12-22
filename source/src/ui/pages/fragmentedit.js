import { docState } from '../../ctx/doc.js'
import { services } from '../../ctx/services.js'
import { el } from '../../util.js'
import { dialog } from '../dom.js'

// Each input corresponds to one marked run in the visible fragment. Preserve
// embedded note anchors, marks and boundaries outside the edited fragment.
export function editPrintedFragment(piece) {
  const tab = docState.tab,
    view = docState.view,
    original = view.state.doc
  const id = piece.dataset.flowId
  if (!id) return false
  /** @type {{node?: import('prosemirror-model').Node, start:number}} */
  const target = { start: 0 }
  original.descendants((n, pos) => {
    if (!target.node && n.attrs.id === id) {
      target.node = n
      target.start = pos + 1
      return false
    }
    return !target.node
  })
  const { node, start } = target
  if (!node?.inlineContent) return false
  const from = Number(piece.dataset.from),
    to = Number(piece.dataset.to),
    edits = []
  const body = el('div', { class: 'box-runs' })
  node.forEach((child, offset) => {
    if (!child.isText) return
    const lo = Math.max(from, offset),
      hi = Math.min(to, offset + child.nodeSize)
    if (lo >= hi) return
    const text = child.text.slice(lo - offset, hi - offset)
    const field = el('textarea', { rows: 2, dir: 'auto' }, text)
    body.append(el('label', {}, 'קטע ' + (edits.length + 1), field))
    edits.push({ lo: start + lo, hi: start + hi, marks: child.marks, text, field })
  })
  if (!edits.length) return false
  dialog({
    title: 'תיקון טקסט בעמוד הספר',
    body,
    buttons: [
      {
        label: 'עדכון בעמוד',
        cls: 'pri',
        click: () => {
          if (docState.tab !== tab || view.state.doc !== original) {
            services.toast('החיבור השתנה. יש לפתוח מחדש את הקטע.')
            return
          }
          const tr = view.state.tr
          for (const edit of edits.reverse()) {
            const text = edit.field.value.replace(/[\r\n]+/g, ' ')
            if (text === edit.text) continue
            if (text) tr.replaceWith(edit.lo, edit.hi, view.state.schema.text(text, edit.marks))
            else tr.delete(edit.lo, edit.hi)
          }
          if (tr.docChanged) view.dispatch(tr)
        }
      },
      { label: 'ביטול' }
    ]
  })
  return true
}
