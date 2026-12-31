// @ts-check
// רמזי עיצוב של רושם בקובץ Word. עיצוב פסקה ש־Word לא מכיר נשמר בחלק נסתר של הקובץ, ובמסמך עצמו
// סימנייה נסתרת עוטפת את הפסקה. Word מציג את הפסקה בקירוב (או כרגילה); רושם קורא את המקור.
// התוכן תמיד נקרא ממה ש־Word שמר – הרמז רק מוסיף עיצוב, ולעולם לא טקסט.
// הפסקה שהרמז שייך לה היא זו שבה הסימנייה נגמרת: טקסט שמוכנס לפני פסקה נכנס לתחילת הסימנייה שלה,
// ופסקה שנמחקה או הועברה לוקחת איתה את הסימנייה (נבדק ב־Word).

import { formatTabs, parseTabs } from './paraframe.js'

export const HINTS_NS = 'urn:ktavya:hints'
export const HINT_MARK = '_kth'
/** סימנייה בפסקה של אות פתיחה במסגרת מעוטרת; אחריה מספר השורות */
export const CAP_MARK = '_ktcap'
// מאפייני פסקה בלי מקבילה ב־Word
export const HINT_KEYS = ['indent2', 'lastCenter', 'ending', 'nudge', 'track', 'wordSpace', 'capLook']

/**
 * המאפיינים שנקבעו ישירות בפסקה (לא מהסגנון) ונשמרים כרמז
 * @param {Record<string, any>} attrs
 */
export function hintAttrs(attrs) {
  /** @type {Record<string, any>} */
  const out = {}
  for (const k of HINT_KEYS) if (attrs[k] != null) out[k] = attrs[k]
  if (parseTabs(attrs.tabs).some(t => t.fixed)) out.tabs = attrs.tabs // התחנות נכתבות ל־Word, והרמז אומר שהן מדויקות
  return Object.keys(out).length ? out : null
}

/**
 * הקירוב ב־Word להזחת שורה שנייה: הזחה תלויה ברוחב המילה הראשונה (עם הרווח שאחריה)
 * @param {string} text טקסט הפסקה
 * @param {(s: string) => number} measure רוחב בנקודות
 * @returns {number} twips; 0 – אין מילה שנייה, ואין קירוב
 */
export function indent2Hanging(text, measure) {
  const m = /^\s*(\S+\s+)(?=\S)/.exec(text)
  return m ? Math.max(0, Math.round(measure(m[1]) * 20)) : 0
}

/** twips → em בעשיריות, כמו בקריאת Word (io/docx/read.js; פחות מ־60 twips נקרא כאפס)
 * @param {number} twips */
const em = twips => (twips > 60 ? Math.round((twips / 240) * 10) / 10 : 0)
/** @param {number | null | undefined} a @param {number} b */
const same = (a, b) => Math.abs((a ?? 0) - b) < 0.051

/** התחנות בלי סימן הדיוק: כך יודעים אם Word שינה אותן @param {any} tabs */
const places = tabs => formatTabs(parseTabs(tabs).map(t => ({ ...t, fixed: false })))

/**
 * החלת רמז על מאפייני פסקה שנקראו מ־Word.
 * כשנכתב קירוב (hang): אם Word לא שינה אותו – הקירוב מוסר וההזחה המקורית חוזרת; אם שינה – Word גובר,
 * והזחת שורה שנייה לא מוחלת (גם לא מהסגנון). רמז בלי קירוב חל תמיד, גם אם הטקסט נערך ב־Word.
 * @param {Record<string, any>} attrs
 * @param {{ a?: Record<string, any>, hang?: number, at?: number, i?: number | null }} hint
 */
export function applyHint(attrs, hint) {
  const a = { ...(hint.a || {}) }
  if (hint.hang) {
    const startSame = hint.at == null || same(attrs.indent, em(hint.at))
    if (attrs.firstIndent != null && same(attrs.firstIndent, -em(hint.hang)) && startSame) {
      attrs.firstIndent = null
      attrs.indent = hint.i ?? null
    } else a.indent2 = false
  }
  for (const k of Object.keys(a)) if (HINT_KEYS.includes(k)) attrs[k] = a[k]
  if (a.tabs && places(a.tabs) === places(attrs.tabs)) attrs.tabs = a.tabs
  return attrs
}

/**
 * לכל פסקה במסמך – הרמז שלה. בכמה רמזים באותה פסקה (אחרי איחוד פסקאות ב־Word) חל זה שגם מתחיל בה.
 * @param {Document} xml document.xml
 * @param {Record<string, any>} hints מהחלק הנסתר
 * @param {(n: Node, name: string) => boolean} isWord
 * @returns {Map<Element, any>}
 */
export function hintsByParagraph(xml, hints, isWord) {
  const out = new Map()
  if (!hints) return out
  /** @param {Node | null} n */
  const paraOf = n => {
    while (n && !isWord(n, 'p')) n = n.parentNode
    return /** @type {Element | null} */ (n)
  }
  /** @type {Map<string, { key: string, start: Element | null }>} */
  const starts = new Map()
  const seen = new Set()
  for (const b of Array.from(xml.getElementsByTagNameNS('*', 'bookmarkStart'))) {
    const id = b.getAttributeNS(b.namespaceURI, 'id')
    if (!id || seen.has(id)) {
      if (id) starts.delete(id)
      continue
    }
    seen.add(id)
    const name = b.getAttributeNS(b.namespaceURI, 'name') || ''
    if (name.startsWith(HINT_MARK)) starts.set(id, { key: name.slice(HINT_MARK.length), start: paraOf(b) })
  }
  /** @type {Map<Element, { key: string, start: Element | null }[]>} */
  const ends = new Map()
  for (const b of Array.from(xml.getElementsByTagNameNS('*', 'bookmarkEnd'))) {
    const s = starts.get(b.getAttributeNS(b.namespaceURI, 'id') || '')
    const p = s && paraOf(b)
    if (!s || !p || !hints[s.key]) continue
    if (!ends.has(p)) ends.set(p, [])
    ends.get(p)?.push(s)
  }
  for (const [p, list] of ends) out.set(p, hints[(list.find(s => s.start === p) || list[0]).key])
  return out
}
