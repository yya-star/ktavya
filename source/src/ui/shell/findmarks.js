// סימון התוצאות של החיפוש באזור הכתיבה
import { Plugin, PluginKey } from 'prosemirror-state'
import { Decoration, DecorationSet } from 'prosemirror-view'

// כשיש יותר תוצאות מזה מסומנות רק אלה שסביב המקום המוצג: סימון של אלפי תוצאות מאלץ את הדפדפן לסדר מחדש את כל החיבור
const MANY = 200
// כמה תווים מסמנים לפני המקום המוצג ואחריו, כדי שגלילה רגילה לא תגיע לקטע שלא סומן
const AROUND = 20000
const SCROLL_WAIT = 120

export const findKey = new PluginKey('find')

function marks(doc, hits, cur, near) {
  const [from, to] = near || [0, doc.content.size],
    decos = []
  hits.forEach((h, i) => {
    if (h.nid || (i !== cur && (h.to < from || h.from > to))) return
    decos.push(Decoration.inline(h.from, h.to, { class: i === cur ? 'find-cur' : 'find-hit' }))
  })
  return DecorationSet.create(doc, decos)
}

// המקומות במסמך שנראים עכשיו, מהראשון עד האחרון. בטורים הסדר על המסך אינו סדר הטקסט, ולכן נבדקות כמה נקודות
function visible(view) {
  const box = view.dom.getBoundingClientRect(),
    left = Math.max(box.left, 0),
    right = Math.min(box.right, innerWidth),
    found = []
  for (const x of [0.25, 0.75])
    for (const y of [0.15, 0.85]) {
      const at = view.posAtCoords({ left: left + (right - left) * x, top: innerHeight * y })
      if (at) found.push(at.pos)
    }
  return found.length ? [Math.min(...found), Math.max(...found)] : null
}

/** הקטע שבו מסמנים תוצאות; null – בכל החיבור */
export function nearby(view, hits) {
  if (hits.length <= MANY) return null
  const seen = visible(view) || [view.state.selection.from, view.state.selection.to]
  return [seen[0] - AROUND, seen[1] + AROUND]
}

export const findPlugin = new Plugin({
  key: findKey,
  state: {
    init() {
      return { hits: [], cur: -1, decos: DecorationSet.empty, range: null, near: null }
    },
    apply(tr, v) {
      const m = tr.getMeta(findKey)
      // הקטע המסומן לחיפוש ("בקטע המסומן") זז עם השינויים בחיבור
      let range = m && 'range' in m ? m.range : v.range
      if (range && tr.docChanged) range = [tr.mapping.map(range[0], -1), tr.mapping.map(range[1], 1)]
      if (m) {
        const near = m.near || null
        return { hits: m.hits, cur: m.cur, decos: marks(tr.doc, m.hits, m.cur, near), range, near }
      }
      if (tr.docChanged) return { hits: [], cur: -1, decos: v.decos.map(tr.mapping, tr.doc), range, near: null }
      return v
    }
  },
  props: {
    decorations(s) {
      return this.getState(s).decos
    }
  },
  view(view) {
    let timer = 0
    const follow = () => {
      timer = 0
      const { hits, cur, near } = findKey.getState(view.state) || {}
      if (!near || view.composing) return
      const seen = visible(view)
      if (!seen || (seen[0] >= near[0] && seen[1] <= near[1])) return
      view.dispatch(view.state.tr.setMeta(findKey, { hits, cur, near: nearby(view, hits) }))
    }
    const onScroll = () => {
      if (!timer && findKey.getState(view.state)?.near) timer = setTimeout(follow, SCROLL_WAIT)
    }
    document.addEventListener('scroll', onScroll, { capture: true, passive: true })
    return {
      destroy() {
        clearTimeout(timer)
        document.removeEventListener('scroll', onScroll, { capture: true })
      }
    }
  }
})
