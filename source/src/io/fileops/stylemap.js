// @ts-check
// מיפוי סגנונות בהמרת קובץ Word לעותק כתביא: לכל סגנון פסקה שבקובץ – סגנון של כתביא, או "כמו שהוא" (גוף, עם העיצוב
// הישיר שנקרא מ־Word). הבחירה נשמרת לפי שם הסגנון (userPrefs.prefs.styleMap) ומוצעת מראש בקובץ הבא.
import { el } from '../../util.js'
import { userPrefs } from '../../ctx/prefs.js'
import { Fragment } from 'prosemirror-model'

// סגנונות של Word שאין מה למפות בהם: הגוף הרגיל, והסגנונות של ההערות והכיתובים
const PLAIN =
  /^(normal|רגיל|default|body text|גוף טקסט|list paragraph|פסקת רשימה|footnote text|טקסט הערת שוליים|endnote text|טקסט הערת סיום|caption|כיתוב|no spacing|ללא מרווח)$/i

/**
 * הצעה לסגנון כתביא לפי שם הסגנון והגופן שלו
 * @param {string} name
 * @param {string} font
 * @param {Record<string, { name: string }>} para סגנונות הפסקה של כתביא
 * @returns {string} מפתח הסגנון, או '' – כמו שהוא
 */
export function suggestStyle(name, font, para) {
  const same = Object.entries(para).find(([k, s]) => k !== 'note' && (s.name === name || k === name))
  if (same) return same[0]
  const n = name.toLowerCase()
  if (/quote|ציטוט|מקור|source/.test(n) || /rashi|רש["״׳']?י/i.test(font + ' ' + name))
    return para.source ? 'source' : ''
  if (/סעיף|seif/.test(n)) return para.seif ? 'seif' : ''
  if (/דיבור|dibur/.test(n)) return para.dibur ? 'dibur' : ''
  if (/סיכום|summary/.test(n)) return para.summary ? 'summary' : ''
  return ''
}

/**
 * הסגנונות שבקובץ שכדאי למפות, עם מספר הפסקאות בכל אחד
 * @param {Map<any, { name: string, font: string }>} wordStyles
 */
export function styleRows(wordStyles) {
  /** @type {Map<string, { name: string, font: string, count: number }>} */
  const rows = new Map()
  for (const { name, font } of wordStyles.values()) {
    if (!name || PLAIN.test(name.trim())) continue
    const r = rows.get(name) || { name, font, count: 0 }
    r.count++
    rows.set(name, r)
  }
  return [...rows.values()].sort((a, b) => b.count - a.count)
}

/**
 * החלת המיפוי על המסמך שנקרא (לא משנה את המקור)
 * @param {import('prosemirror-model').Node} doc
 * @param {Map<string, { name: string }>} wordStyles מזהה פסקה → סגנון ב־Word
 * @param {Record<string, string>} map שם סגנון ב־Word → מפתח סגנון בכתביא ('' – כמו שהוא)
 */
export function applyStyleMap(doc, wordStyles, map) {
  /** @param {import('prosemirror-model').Node} n @returns {import('prosemirror-model').Node} */
  const copy = n => {
    if (n.isText || !n.childCount) return withStyle(n, n)
    const kids = []
    n.forEach(c => kids.push(copy(c)))
    return withStyle(n, n.copy(Fragment.fromArray(kids)))
  }
  /** @param {import('prosemirror-model').Node} src @param {import('prosemirror-model').Node} n */
  const withStyle = (src, n) => {
    const key = map[wordStyles.get(src.attrs?.id)?.name || '']
    return key ? n.type.create({ ...n.attrs, style: key }, n.content, n.marks) : n
  }
  return copy(doc)
}

/**
 * החלק בתצוגה המקדימה: טבלה "סגנון בקובץ ← סגנון בכתביא". רק כשיש סגנונות לא מוכרים
 * @param {Map<any, { name: string, font: string }>} wordStyles
 * @param {Record<string, { name: string }>} para
 * @returns {{ el: HTMLElement, value: () => Record<string, string> } | null}
 */
export function styleMapSection(wordStyles, para) {
  const rows = styleRows(wordStyles)
  if (!rows.length) return null
  const saved = userPrefs.prefs.styleMap || {}
  /** @type {[string, HTMLSelectElement][]} */
  const selects = []
  const opts = [
    ['', 'כמו שהוא (גוף)'],
    ...Object.entries(para)
      .filter(([k]) => k !== 'note')
      .map(([k, s]) => [k, s.name])
  ]
  const table = el(
    'table',
    { class: 'tbl style-map' },
    el('tr', {}, el('th', {}, 'סגנון בקובץ'), el('th', {}, 'פסקאות'), el('th', {}, 'סגנון בכתביא')),
    ...rows.map(r => {
      const want = r.name in saved ? saved[r.name] : suggestStyle(r.name, r.font, para)
      const sel = /** @type {HTMLSelectElement} */ (
        el(
          'select',
          { 'aria-label': 'סגנון בכתביא עבור ' + r.name },
          ...opts.map(([k, n]) => el('option', { value: k }, n))
        )
      )
      sel.value = para[want] ? want : ''
      selects.push([r.name, sel])
      return el('tr', {}, el('td', {}, r.name), el('td', {}, String(r.count)), el('td', {}, sel))
    })
  )
  return {
    el: el(
      'details',
      { open: true, class: 'style-map-box' },
      el('summary', {}, 'סגנונות מהקובץ ← סגנונות של כתביא'),
      el('p', { class: 'hint' }, 'ההצעות לפי שם הסגנון והגופן שלו. הבחירה נשמרת לקבצים הבאים.'),
      table
    ),
    value: () => {
      const map = Object.fromEntries(selects.map(([n, s]) => [n, s.value]))
      userPrefs.prefs.styleMap = { ...saved, ...map }
      userPrefs.savePrefs()
      return map
    }
  }
}
