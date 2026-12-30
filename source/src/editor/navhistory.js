// @ts-check
// "חזרה למקום הקודם" כמו ב־Word (Ctrl+Alt+Z / Shift+F5 ב־Word): כל קפיצה רחוקה של הסמן בלי שינוי טקסט
// (חיפוש, מבנה, קפיצה לעמוד, מעבר לביאור, סימנייה, לחיצה רחוקה) נרשמת, והפקודה nav_back חוזרת אחורה צעד אחר צעד.
// כשאין קפיצות – חוזרים למקום העריכה האחרון. המקומות ממופים דרך כל שינוי במסמך, כך שהם נשארים נכונים.
import { Plugin, PluginKey, TextSelection } from 'prosemirror-state'

export const navKey = new PluginKey('navHistory')
const FAR = 200 // מרחק (בתווים) שנחשב קפיצה
const MAX = 30

export const navHistoryPlugin = new Plugin({
  key: navKey,
  state: {
    init: () => ({ stack: [], lastEdit: null }),
    apply(tr, v, oldState, newState) {
      let { stack, lastEdit } = v
      if (tr.docChanged) {
        stack = stack.map(p => tr.mapping.map(p))
        lastEdit = newState.selection.head
      }
      const back = tr.getMeta(navKey)
      if (back) return { stack: back.stack, lastEdit }
      if (!tr.docChanged && tr.selectionSet) {
        const a = oldState.selection.head,
          b = newState.selection.head
        if (Math.abs(a - b) > FAR && stack[stack.length - 1] !== a) stack = [...stack, a].slice(-MAX)
      }
      return stack === v.stack && lastEdit === v.lastEdit ? v : { stack, lastEdit }
    }
  }
})

// מחזיר false כשאין לאן לחזור
export function navBack(view) {
  const st = navKey.getState(view.state)
  if (!st) return false
  const stack = [...st.stack]
  let pos = stack.pop()
  const here = view.state.selection.head
  while (pos != null && Math.abs(pos - here) <= FAR) pos = stack.pop()
  if (pos == null) pos = st.lastEdit != null && Math.abs(st.lastEdit - here) > 0 ? st.lastEdit : null
  if (pos == null) return false
  pos = Math.max(0, Math.min(pos, view.state.doc.content.size))
  const tr = view.state.tr
    .setSelection(TextSelection.near(view.state.doc.resolve(pos)))
    .setMeta(navKey, { stack })
    .scrollIntoView()
  view.dispatch(tr)
  view.focus()
  return true
}
