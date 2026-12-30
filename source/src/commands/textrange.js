// @ts-check
// על איזה טקסט פועלת פקודת עיצוב: הטווחים שבבחירה, המילה שבסמן, והעיצוב שבתחילת הבחירה

/** כל הטווחים של הבחירה (בבחירה לפי סגנון יש הרבה – editor/styleselect.js) @returns {[number, number][]} */
export const spansOf = sel => sel.ranges.map(r => [r.$from.pos, r.$to.pos])

const LETTER = /[\p{L}\p{M}\p{N}_'"׳״’]/u
const QUOTE = /["'״”’]/

/** המילה שהסמן בתוכה, או null. edges – גם כשהסמן צמוד לתחילת המילה או לסופה
 * @returns {[number, number] | null} */
export function wordAt(state, edges = false) {
  const { $from, empty } = state.selection
  const { parent, parentOffset: at } = $from
  if (!empty || !parent.inlineContent) return null
  let chars = ''
  parent.forEach(node => (chars += node.isText ? node.text : '\ufffc'.repeat(node.nodeSize)))
  const inWord = i => i >= 0 && i < chars.length && LETTER.test(chars[i])
  const before = inWord(at - 1),
    after = inWord(at)
  if (edges ? !before && !after : !before || !after) return null
  let from = at,
    to = at
  while (inWord(from - 1)) from--
  while (inWord(to)) to++
  // גרשיים שעוטפים את המילה אינם חלק ממנה (גרש בסופה כן: ר׳)
  while (from < to && QUOTE.test(chars[from])) from++
  while (to > from && /["״”]/.test(chars[to - 1])) to--
  if (from === to || at < from || at > to) return null
  return [$from.start() + from, $from.start() + to]
}

/** הסימונים שבתחילת הבחירה: של הטקסט הראשון שבתוכה, ולא של מה שלפניה */
export function firstMarks(state) {
  const { from, to, empty, $from } = state.selection
  if (state.storedMarks) return state.storedMarks
  /** @type {readonly import('prosemirror-model').Mark[] | null} */
  let marks = null
  if (!empty)
    state.doc.nodesBetween(from, to, node => {
      if (!marks && node.isText) marks = node.marks
      return !marks
    })
  return marks || $from.marks()
}
