// עריכת סיפור אחד של עלון בתוך המסגרת: שאר הסיפורים מוסתרים, הסמן נשאר בתוך הסיפור,
// ו־Ctrl+A בוחר רק את הסיפור. מופעל ב־tr.setMeta(leafKey, storyId) ונכבה ב־null.
import { Plugin, PluginKey, TextSelection } from 'prosemirror-state'
import { Decoration, DecorationSet } from 'prosemirror-view'
import { schema } from '../doc/schema.js'
import { storyRanges } from './model.js'

export const leafKey = new PluginKey('leafletStory')

const rangeOf = (doc, id) => (id ? storyRanges(doc).get(id) : null)

export const leafletPlugin = new Plugin({
  key: leafKey,
  state: {
    init: () => null,
    apply(tr, cur) {
      const m = tr.getMeta(leafKey)
      return m !== undefined ? m : cur
    }
  },
  props: {
    decorations(state) {
      const id = leafKey.getState(state)
      if (!id) return null
      const r = rangeOf(state.doc, id)
      const decos = []
      state.doc.forEach((n, pos) => {
        if (r && pos >= r.from && pos < r.to) return
        decos.push(Decoration.node(pos, pos + n.nodeSize, { class: 'ly-hide' }))
      })
      return DecorationSet.create(state.doc, decos)
    },
    handleKeyDown(view, e) {
      const id = leafKey.getState(view.state)
      if (!id) return false
      if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.key === 'a' || e.key === 'A' || e.code === 'KeyA')) {
        const r = rangeOf(view.state.doc, id)
        if (!r) return false
        const sel = TextSelection.between(
          view.state.doc.resolve(r.from + 1),
          view.state.doc.resolve(Math.max(r.from + 1, r.to - 1))
        )
        view.dispatch(view.state.tr.setSelection(sel))
        e.preventDefault()
        return true
      }
      return false
    }
  },
  // הסיפור לא מתרוקן לגמרי, והבחירה לא יוצאת ממנו
  appendTransaction(trs, old, state) {
    const id = leafKey.getState(state)
    if (!id) return null
    const r = rangeOf(state.doc, id)
    if (!r) return null
    let tr = null
    if (r.to <= r.from) {
      tr = state.tr.insert(r.from, schema.nodes.paragraph.create())
      tr.setSelection(TextSelection.create(tr.doc, r.from + 1))
      return tr
    }
    const { from, to } = state.selection
    if (from < r.from || to > r.to) {
      const clamp = p => Math.max(r.from + 1, Math.min(r.to - 1, p))
      const a = state.doc.resolve(clamp(state.selection.anchor)),
        h = state.doc.resolve(clamp(state.selection.head))
      tr = state.tr.setSelection(TextSelection.between(a, h, h.pos >= a.pos ? 1 : -1))
    }
    return tr
  }
})
