// @ts-check
// תווית בשוליים לפסקה עם טורים משלה ("2 טורים ▾"), כדי לראות ולנהל טורים לפסקה (docs/COLUMNS-PLAN.md).
// מופיעה רק כשהפסקה נבחרה (בחירה של טקסט, לא סתם סמן) – כדי לא להפריע לרצף הכתיבה. אותן אפשרויות גם בתפריט
// של העכבר הימני ובלשונית.
// התווית בלי טקסט ב־DOM (הכיתוב מ־CSS), ממוקמת מחוץ לזרימה – לא משנה מדידה ועימוד, ולא מודפסת.
import { Plugin, TextSelection } from 'prosemirror-state'
import { Decoration, DecorationSet } from 'prosemirror-view'
import { docState } from '../ctx/doc.js'
import { colsActive } from '../doc/sections.js'
import { menu } from '../ui/dom.js'
import { runCommand } from '../commands/keys.js'

const label = n => (n === 1 ? 'טור אחד' : n + ' טורים')
function tag(pos, n) {
  const s = document.createElement('span')
  s.className = 'cols-tag'
  s.contentEditable = 'false'
  s.dataset.label = label(n) + ' ▾'
  s.title = 'טורים לפסקה הזו – לחיצה לשינוי'
  s.addEventListener('mousedown', e => {
    e.preventDefault()
    e.stopPropagation()
    const v = docState.view
    try {
      const $p = v.state.doc.resolve(pos + 1)
      v.dispatch(v.state.tr.setSelection(TextSelection.near($p)))
    } catch (err) {}
    menu(s, colsMenuItems())
  })
  return s
}
/** האפשרויות של טורים לפסקה – לתווית ולתפריט של העכבר הימני */
export function colsMenuItems() {
  /** @type {any[]} */
  const items = [
    ['cols_1', 'טור אחד (ברוחב מלא)'],
    ['cols_2', 'שני טורים'],
    ['cols_3', 'שלושה טורים']
  ].map(([id, l]) => ({ label: l, run: () => runCommand(id) }))
  items.push(
    '-',
    { label: 'כמו החיבור (ביטול)', run: () => runCommand('cols_inherit') },
    { label: 'עוד…', run: () => runCommand('columns_dialog') }
  )
  return items
}
const cache = new WeakMap()
export const colsTagPlugin = new Plugin({
  props: {
    decorations(state) {
      if (!docState.meta || docState.meta.word || docState.meta.leaflet || !colsActive(docState.meta)) return null
      const { from, to, empty } = state.selection
      if (empty) return null
      const c = cache.get(state.doc)
      if (c && c.from === from && c.to === to) return c.set
      const decos = []
      state.doc.forEach((n, pos) => {
        if (n.attrs?.cols && n.isTextblock && pos <= to && pos + n.nodeSize >= from)
          decos.push(
            Decoration.widget(pos + 1, () => tag(pos, n.attrs.cols), {
              side: -1,
              ignoreSelection: true,
              key: 'ct' + pos + '-' + n.attrs.cols
            })
          )
      })
      const set = decos.length ? DecorationSet.create(state.doc, decos) : DecorationSet.empty
      cache.set(state.doc, { from, to, set })
      return set
    }
  }
})
