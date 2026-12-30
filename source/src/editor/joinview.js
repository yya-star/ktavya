// @ts-check
// מסגרת אחת לפסקאות רצופות עם אותם גבולות, בעורך (doc/borderjoin.js; בעימוד – layout/engine/serialize.js)
import { Plugin } from 'prosemirror-state'
import { Decoration, DecorationSet } from 'prosemirror-view'
import { docState } from '../ctx/doc.js'
import { borderJoins } from '../doc/borderjoin.js'
import { simpleTextChange } from './plugins.js'

function decorate(doc) {
  if (!docState.meta) return DecorationSet.empty
  const joins = borderJoins(doc, docState.meta)
  if (!joins.size) return DecorationSet.empty
  /** @type {Decoration[]} */
  const list = []
  doc.descendants((node, pos) => {
    const join = joins.get(node)
    if (join)
      list.push(
        Decoration.node(pos, pos + node.nodeSize, { style: [join.above, join.below].filter(Boolean).join(';') })
      )
    return !node.isTextblock
  })
  return DecorationSet.create(doc, list)
}

/** @type {Plugin<DecorationSet>} */
export const borderJoinPlugin = new Plugin({
  state: {
    init: (_, state) => decorate(state.doc),
    apply(tr, old) {
      const meta = tr.getMeta('metaChanged')
      if (!tr.docChanged && !meta) return old
      return !meta && simpleTextChange(tr) ? old.map(tr.mapping, tr.doc) : decorate(tr.doc)
    }
  },
  props: {
    decorations(state) {
      return this.getState(state)
    }
  }
})
