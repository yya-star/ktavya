// סימונים של תוספים בחיבור: קישוטים (decorations) בלבד – לא נכנסים למסמך, לא לקובץ ולא להיסטוריית הביטול.
// כל תוסף מחזיק קבוצה משלו; עם כל שינוי בחיבור הסימונים זזים עם הטקסט. לחיצה על סימון נשלחת לתוסף שלו.
import { Plugin, PluginKey } from 'prosemirror-state'
import { Decoration, DecorationSet } from 'prosemirror-view'
import { findPara, posAt } from './paras.js'

export const marksKey = new PluginKey('pluginMarks')
export const MARK_STYLES = ['underline', 'dotted', 'highlight']
const MAX_MARKS = 5000
let onClick = null

/** מי מקבל לחיצה על סימון: (מזהה תוסף, מזהה סימון) */
export function setMarkClickHandler(fn) {
  onClick = fn
}

export const pluginMarksPlugin = new Plugin({
  key: marksKey,
  state: {
    init: () => new Map(),
    apply(tr, sets) {
      const m = tr.getMeta(marksKey)
      let next = sets
      if (tr.docChanged && sets.size) {
        next = new Map()
        for (const [pid, set] of sets) next.set(pid, set.map(tr.mapping, tr.doc))
      }
      if (m) {
        if (next === sets) next = new Map(sets)
        if (m.set) next.set(m.pid, m.set)
        else next.delete(m.pid)
      }
      return next
    }
  },
  props: {
    decorations(state) {
      const sets = marksKey.getState(state)
      if (!sets?.size) return null
      return sets.size === 1
        ? [...sets.values()][0]
        : DecorationSet.create(
            state.doc,
            [...sets.values()].flatMap(s => s.find())
          )
    },
    handleClick(view, pos) {
      const sets = marksKey.getState(view.state)
      if (!sets?.size || !onClick) return false
      for (const [pid, set] of sets) {
        const hit = set.find(pos, pos).find(d => d.from < pos || d.to > pos)
        if (hit) onClick(pid, hit.spec.id)
      }
      return false
    }
  }
})

/** החלפת כל הסימונים של תוסף. marks: [{ para, start, end, id, style, title }] */
export function setPluginMarks(view, pid, marks) {
  if (!Array.isArray(marks) || marks.length > MAX_MARKS) throw Error('רשימת הסימונים אינה תקינה (עד ' + MAX_MARKS + ')')
  const doc = view.state.doc
  const cache = new Map()
  const decos = []
  for (const m of marks) {
    if (!m || !Number.isInteger(m.start) || !Number.isInteger(m.end) || m.start < 0 || m.end <= m.start)
      throw Error('סימון אינו תקין')
    const style = MARK_STYLES.includes(m.style) ? m.style : 'underline'
    if (!cache.has(m.para)) cache.set(m.para, findPara(doc, m.para))
    const para = cache.get(m.para)
    if (!para) continue // הפסקה נמחקה בינתיים
    const attrs = { class: 'plg-mark plg-' + style, 'data-plugin': pid }
    if (typeof m.title === 'string' && m.title) attrs.title = m.title.slice(0, 300)
    decos.push(
      Decoration.inline(posAt(para, m.start), posAt(para, m.end), attrs, {
        id: typeof m.id === 'string' || typeof m.id === 'number' ? m.id : null
      })
    )
  }
  const set = decos.length ? DecorationSet.create(doc, decos) : null
  view.dispatch(view.state.tr.setMeta(marksKey, { pid, set }).setMeta('addToHistory', false))
  return decos.length
}

export function clearPluginMarks(view, pid) {
  if (marksKey.getState(view.state)?.has(pid)) view.dispatch(view.state.tr.setMeta(marksKey, { pid, set: null }))
}
