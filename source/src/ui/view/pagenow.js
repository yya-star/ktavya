// @ts-check
// איפה אנחנו בעמודים: העמוד שהסמן בו, העמוד שעל המסך, וכמה עמודים יש – בדפי הכתיבה או בעימוד הספר, לפי מה שמוצג
import { docState } from '../../ctx/doc.js'
import { userPrefs } from '../../ctx/prefs.js'
import { services } from '../../ctx/services.js'
import { pageLabel } from '../../doc/pagenumbers.js'
import { printLayoutOn } from '../pages/printlayout.js'
import { usesWritingPages } from '../pages/printmode.js'

/** דפי הכתיבה הם העמודים שעל המסך (ולא עימוד הספר). בכתיבה לצד העימוד – לפי מה שמודפס */
export function onWritingPages() {
  if (!services.pageWrite?.active) return false
  return !!docState.meta?.word || userPrefs.prefs.view !== 'split' || printLayoutOn() || usesWritingPages()
}

/** כמה גבולות יש עד המיקום pos, כלומר באיזה עמוד הוא (מ־0) @param {number[]} breaks @param {number} pos */
export function pageOfPos(breaks, pos) {
  let a = 0,
    b = breaks.length
  while (a < b) {
    const mid = (a + b) >> 1
    if (breaks[mid] <= pos) a = mid + 1
    else b = mid
  }
  return a
}
/** הסמן נראה עכשיו בחלון הכתיבה */
function caretShown() {
  const pane = services.pageWrite?.ws.editorPane.getBoundingClientRect(),
    { view } = docState
  if (!pane || !view.dom.getClientRects().length) return false
  const { top, bottom } = view.coordsAtPos(view.state.selection.head)
  return bottom > pane.top && top < pane.bottom
}
export const writingBreaks = () => (services.pageWrite?.pages || []).filter(p => p.brk).map(p => p.brk.pos)

/** הביאור שעורכים עכשיו @returns {string | null} */
const noteAtCaret = () => docState.activeInner?.node?.attrs.id || null

function writingCaret() {
  const pw = services.pageWrite,
    id = noteAtCaret(),
    held = id ? pw.pages.findIndex(p => p.notes?.some(n => n.id === id)) : -1
  return held >= 0 ? held : pageOfPos(writingBreaks(), docState.view.state.selection.head)
}

/** העמוד של מיקום בחיבור בעימוד הספר; -1 כשאינו ידוע @param {any} result @param {number} pos @param {string | null} [noteId] */
export function bookPageAt(result, pos, noteId = null) {
  if (noteId && result.pageOf) return result.pageOf(noteId, 0) ?? -1
  const $pos = docState.view.state.doc.resolve(pos)
  for (let d = $pos.depth; d > 0; d--) {
    const id = $pos.node(d).attrs.id
    if (!id) continue
    if (result.pageOf) return result.pageOf(id, pos - $pos.start(d)) ?? -1
    const key = CSS.escape(id)
    return result.els.findIndex(p => p.querySelector(`[data-flow-id="${key}"],[data-bid="${key}"]`))
  }
  return -1
}

/** העמוד הראשון בשורה שעל המסך (עמודים זה לצד זה) */
function firstInRow(pv) {
  let page = pv.currentPage()
  const tops = [...pv.wrap.querySelectorAll('.page, .pl-shell')].map(p => p.getBoundingClientRect().top)
  while (page > 0 && Math.abs(tops[page - 1] - tops[page]) < 2) page--
  return page
}

/** visible ו־last – הראשון והאחרון בשורת העמודים שבראש המסך
 * @returns {{ source: 'writing' | 'book', count: number, caret: () => number, visible: () => number,
 *   last: () => number, goto: (index: number) => void } | null} העמודים שעל המסך; null כשהחיבור לא מחולק עכשיו לעמודים */
export function pagesNow() {
  if (!docState.view || !docState.meta || docState.meta.leaflet) return null
  const pw = services.pageWrite,
    pv = services.pv
  if (onWritingPages())
    return pw.pages.length
      ? {
          source: 'writing',
          count: pw.pages.length,
          caret: writingCaret,
          visible: () => pw.currentPage(),
          last: () => pw.currentPage(),
          goto: i => pw.gotoPage(i)
        }
      : null
  const result = pv?.state.result,
    count = result ? pv.state.total : pv?.sheets?.count || 0
  if (!count || !['split', 'pages'].includes(userPrefs.prefs.view)) return null
  return {
    source: 'book',
    count,
    caret: () => {
      const page = result ? bookPageAt(result, docState.view.state.selection.head, noteAtCaret()) : -1
      return page < 0 ? pv.currentPage() : page
    },
    visible: () => firstInRow(pv),
    last: () => pv.currentPage(),
    goto: i => pv.gotoPage(i)
  }
}

/** העמוד הנוכחי (מ־0), לשורת המצב ולהדפסה: של הסמן כשהוא על המסך (או תמיד, עם byCaret), ואחרת מה שבראש המסך
 * @param {NonNullable<ReturnType<typeof pagesNow>>} now @param {boolean} [byCaret] */
export const currentIndex = (now, byCaret = false) =>
  Math.max(
    0,
    Math.min(now.count - 1, byCaret || (now.source === 'writing' && caretShown()) ? now.caret() : now.visible())
  )

/** המספר שמודפס על העמוד (למשל כ״ג), גם כשמקטע או פרק ממוספר לעצמו @param {number} index @returns {string} */
export function printedLabel(index) {
  const own = onWritingPages()
    ? services.pageWrite.numbers?.label(index)
    : services.pv?.state.result?.els?.[index]?.dataset.numbered
  return own || pageLabel(docState.meta, index)
}
/** @param {number} index @param {number} count */
export const livePagesText = (index, count) =>
  `עמוד ${(index + 1).toLocaleString('he-IL')} מתוך ${count.toLocaleString('he-IL')}`
