// @ts-check
// אילו פסקאות מציגות את הטאבים לפי התחנות שלהן (layout/tabfit.js), ומה המרחק בין תחנות ברירת המחדל.
// meta.settings.tabStop – המרחק במ״מ; יש בכל חיבור חדש ובכל קובץ Word שנפתח. בחיבור ישן בלי הערך טאב בלי תחנות נשאר כמו שהיה.
import { endTab, parseTabs, tabsOf } from './paraframe.js'

export const TAB_GAP = 12.7 // חצי אינץ׳, כמו ב־Word
/** @param {any} meta @returns {number | null} */
export function tabGap(meta) {
  const mm = Number(meta?.settings?.tabStop)
  return mm >= 1 && mm <= 200 ? mm : null
}

/** @type {WeakMap<import('prosemirror-model').Node, boolean>} */
const known = new WeakMap()
/** יש בפסקה תו טאב? @param {import('prosemirror-model').Node} node */
export function hasTab(node) {
  let has = known.get(node)
  if (has === undefined) {
    has = false
    node.forEach(c => (has ||= !!c.text?.includes('\t')))
    known.set(node, has)
  }
  return has
}

/** התחנות של פסקה שהטאבים שלה נמדדים, או null כשאין בה טאב שצריך למדוד
 * @param {import('prosemirror-model').Node} node @param {any} meta
 * @returns {{ stops: string, gap: number, end: ReturnType<typeof endTab> } | null} */
export function tabPlan(node, meta) {
  if (!node.isTextblock || !hasTab(node)) return null
  const text = tabsOf(node, meta),
    stops = parseTabs(text),
    gap = tabGap(meta)
  // תחנת התחלה אחת מהסוג הישן מוצגת ב־tab-size, כמו תמיד
  if (!gap && !(stops.length > 1 || stops.some(t => t.fixed || t.align !== 'start'))) return null
  return { stops: stops.length ? String(text) : '', gap: gap || TAB_GAP, end: endTab(text) }
}
