// @ts-check
// ‎Alt+X כמו ב־Word: קוד יוניקוד שלפני הסמן (05D0 או U+05D0) הופך לתו, ותו הופך לקוד שלו.
import { TextSelection } from 'prosemirror-state'

const CODE = /(?:u\+)?([0-9a-f]+)$/i
// בלי תווי בקרה, חצאי תווים וקודים שאין להם תו
const isPrintable = n => n <= 0x10ffff && !/[\p{Cc}\p{Cs}\p{Co}\p{Cn}]/u.test(String.fromCodePoint(n))

// קוד של ארבע עד שש ספרות גם כשהוא צמוד לטקסט שלפניו; קוד קצר יותר – רק כמילה שלמה
function codeAtEnd(text) {
  const m = CODE.exec(text)
  if (!m) return null
  const run = m[1]
  for (let size = Math.min(6, run.length); size >= 2; size--) {
    if (size < 4 && (size < run.length || /[\p{L}\p{N}]/u.test(text.at(-m[0].length - 1) || ''))) return null
    const n = parseInt(run.slice(-size), 16)
    if (isPrintable(n)) return { size: size === run.length ? m[0].length : size, text: String.fromCodePoint(n) }
  }
  return null
}

/** @param {string} text הטקסט שלפני הסמן, או המסומן @returns {{ size: number, text: string } | null} */
export function toggleCode(text) {
  const code = codeAtEnd(text)
  if (code) return code
  const last = [...text].at(-1)
  if (!last || last === '\ufffc' || !isPrintable(last.codePointAt(0) || 0)) return null
  return { size: last.length, text: (last.codePointAt(0) || 0).toString(16).toUpperCase().padStart(4, '0') }
}

/** @param {any} view */
export function toggleUnicode(view) {
  const { state } = view,
    { selection, doc } = state
  if (!(selection instanceof TextSelection) || !selection.$from.sameParent(selection.$to)) return false
  const { $from, $to, empty, to } = selection
  const text = empty
    ? $from.parent.textBetween(Math.max(0, $from.parentOffset - 12), $from.parentOffset, '\ufffc', '\ufffc')
    : $from.parent.textBetween($from.parentOffset, $to.parentOffset, '\ufffc', '\ufffc')
  const change = toggleCode(text)
  if (!change) return false
  const from = to - change.size
  const tr = state.tr.replaceWith(from, to, state.schema.text(change.text, doc.nodeAt(from)?.marks))
  view.dispatch(tr.setSelection(TextSelection.create(tr.doc, from + change.text.length)).scrollIntoView())
  return true
}
