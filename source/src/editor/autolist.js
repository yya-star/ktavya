// @ts-check
// מספור אוטומטי כמו ב־Word: בתחילת פסקה רגילה מקלידים "1." / "א." / "(ב)" ואחריהם רווח – הפסקה הופכת לרשימה
// ממוספרת מהמספר שהוקלד; "-" או "*" ורווח – רשימת תבליטים. Ctrl+Z מיד אחרי מחזיר את הטקסט שהוקלד.
// כיבוי: הגדרות › ממשק וסרגל › "מספור אוטומטי" (prefs.autoList).
import { Plugin, TextSelection } from 'prosemirror-state'
import { wrapInList } from 'prosemirror-schema-list'
import { schema } from '../doc/schema.js'
import { docState } from '../ctx/doc.js'
import { userPrefs } from '../ctx/prefs.js'
import { services } from '../ctx/services.js'
import { readGematria } from '../shared/gematria.js'
import { gematria } from '../util.js'
import { cellOf } from '../doc/flatlines.js'
import { wordToggleList } from '../word/wordlists.js'

// מה שהוקלד לפני הרווח → סוג הרשימה ומספר ההתחלה
export function autoListKind(prefix) {
  let m = /^(\d{1,3})[.)]$/.exec(prefix)
  if (m) return { kind: 'decimal', order: +m[1] }
  m = /^\(?([א-ת]{1,3})[.)]$/.exec(prefix)
  if (m) {
    const n = readGematria(m[1])
    // רק מספר עברי כמו שהחיבור כותב אותו (א, ב, יא, טו...). "אב." או מילה כמו "על." אינם מספר, וגם לא "ערב."
    // כשהחלפת הצירופים כבויה
    if (gematria(n) !== m[1]) return null
    // "(א)" / "א)" – רשימה בסוגר (א), ולא בנקודה
    return n > 0 && n < 400 ? { kind: prefix.endsWith(')') ? 'heb-paren' : 'heb', order: n } : null
  }
  if (/^[-*•]$/.test(prefix)) return { kind: 'bullet' }
  return null
}

export const autoListPlugin = new Plugin({
  props: {
    handleTextInput(view, from, to, text) {
      if (text !== ' ' || from !== to || userPrefs.prefs?.autoList === false || view !== docState.view) return false
      const { state } = view,
        $f = state.doc.resolve(from)
      const par = $f.parent
      if (par.type !== schema.nodes.paragraph || $f.parentOffset > 6) return false
      for (let d = $f.depth - 1; d > 0; d--) if ($f.node(d).type.name === 'list_item') return false
      const inCell = !docState.meta?.word && !!cellOf($f)
      if (par.attrs.li || (docState.meta?.word && cellOf($f))) return false
      const prefix = par.textBetween(0, $f.parentOffset, '￼', '￼')
      if (prefix.length !== $f.parentOffset) return false
      const k = autoListKind(prefix)
      if (!k) return false
      const start = $f.start()
      // שלב 1: הטקסט עם הרווח (כדי ש־Ctrl+Z יחזיר אותו), שלב 2: ההמרה לרשימה – אירוע ביטול נפרד
      view.dispatch(state.tr.insertText(' ', from, to))
      // סוגר את אירוע הביטול של ההקלדה, כך שההמרה היא אירוע משלה
      view.dispatch(view.state.tr.setMeta('closeHistory$', true))
      // מחיקת המספר שהוקלד והפיכה לרשימה – טרנזקציה אחת (אחרת אלה שני צעדי ביטול נפרדים, כי הטווחים לא צמודים)
      const tr = view.state.tr.delete(start, start + prefix.length + 1)
      if (docState.meta?.word) {
        // המחיקה והרשימה בעסקה אחת: Ctrl+Z מבטל את הרשימה ומחזיר את "1." שהוקלד
        if (!wordToggleList(k.kind === 'bullet' ? 'bullet' : k.kind, tr)) return true
      } else if (inCell) {
        // בתא הפסקה עצמה נעשית פריט
        const li = { level: 0, kind: k.kind, ...(k.order > 1 ? { start: k.order } : {}) }
        view.dispatch(tr.setNodeMarkup(start - 1, null, { ...par.attrs, li }))
      } else {
        const type = k.kind === 'bullet' ? schema.nodes.bullet_list : schema.nodes.ordered_list
        const attrs = k.kind === 'bullet' ? {} : { kind: k.kind, order: k.order }
        let ok = false
        wrapInList(type, attrs)(view.state.apply(tr), t2 => {
          for (const st of t2.steps) tr.step(st)
          tr.setSelection(TextSelection.create(tr.doc, t2.selection.from, t2.selection.to))
          ok = true
        })
        view.dispatch(tr)
        if (!ok) return true
      }
      services.toast?.('נוצרה רשימה אוטומטית (Ctrl+Z מבטל)', [], 2500)
      return true
    }
  }
})
