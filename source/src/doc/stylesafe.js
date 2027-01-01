// @ts-check
// סגנונות שמגיעים מקובץ אחר או מההעדפות: נשארים רק ערכים פשוטים שמותר להם להיכנס ל־CSS ול־XML
import { parseTabs, formatTabs } from './paraframe.js'
import { hangOf } from './hangindent.js'
import { formatEdges, parseEdges } from './paraborders.js'

const FREE = new Set(['name', 'numBefore', 'numAfter', 'leadEnd']) // טקסט שהמשתמש כותב, ולא נכנס ל־CSS
const UNSAFE = /[<>{};"'\\()\n]/
const COLOR = /^#[0-9a-f]{6}$/i
const COLORS = new Set(['color', 'borderColor', 'shade', 'bg'])
const clear = value => value === null || value === undefined

/** @param {string} key @param {any} v */
function value(key, v) {
  if (key === 'edges') return formatEdges(parseEdges(v))
  if (key === 'tabs') return formatTabs(parseTabs(v))
  if (COLORS.has(key)) return COLOR.test(v) ? v : null
  if (typeof v === 'number') return Number.isFinite(v) && Math.abs(v) <= 1000 ? v : null
  if (typeof v === 'boolean') return v
  if (key === 'indent2' && hangOf(v)) return v // התווים נשמרים בתכונה של הפסקה, ולא ב־CSS
  if (typeof v === 'string') return v.length <= 120 && (FREE.has(key) || !UNSAFE.test(v)) ? v : null
  if (key === 'leadFmt' && v && typeof v === 'object') return cleanStyleRecord(v)
  return null
}
/** גופן או גודל שלא היו תקינים נלקחים מ־base @param {any} st @param {any} [base] */
export function cleanStyleRecord(st, base = null) {
  /** @type {Record<string, any>} */
  const out = {}
  for (const [k, v] of Object.entries(st || {})) {
    const ok = /^[a-zA-Z]\w{0,30}$/.test(k) && !clear(v) ? value(k, v) : null
    if (!clear(ok)) out[k] = ok
  }
  for (const k of base ? ['font', 'size'] : []) out[k] ||= base[k]
  return out
}
/** @param {any} styles meta.styles @returns {any} */
export function cleanStyles(styles) {
  /** @type {any} */
  const out = {}
  for (const group of ['para', 'heading', 'chars', 'wchars'])
    if (styles?.[group] && typeof styles[group] === 'object')
      out[group] = Object.fromEntries(
        Object.entries(styles[group])
          .filter(([id]) => /^[\w-]{1,40}$/.test(id) && !['__proto__', 'constructor', 'prototype'].includes(id))
          .map(([id, st]) => [id, cleanStyleRecord(st)])
      )
  return out
}
