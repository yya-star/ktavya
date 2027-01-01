// המראה שתבנית עימוד נושאת איתה: סגנונות, מספור כותרות, צורת הציונים והמפריד.
// בתוך רושם המראה הוא רשימה שטוחה (מפתח ← ערך; null = לא מוגדר), כדי שאפשר יהיה להחיל, להשוות ולהחזיר כל שדה לבדו.
// בקובץ התבנית הוא נכתב פעמיים: style – החלק שכל תוכנות רושם מבינות, ו־app.roshem – כל השדות של רושם.
import { HEADING_FORMATS, MARK_FORMATS, NUMBER_FORMS, PARA_NUM_FORMATS } from '../util.js'
import { cleanArt } from '../shared/ornaments/titleart.js'
import { COVER_LOOKS } from './cover.js'
import { HEADING_DECOS } from './model.js'
import { RULE_STYLES } from './notelook.js'
import { formatEdges, parseEdges } from './paraborders.js'

const APP = 'roshem',
  APP_NAME = /^roshem(-[a-z]{1,20})?$/,
  APP_MAX = 20000
// סגנונות הטקסט הראשי: שדות הגוף בתבנית חלים על שלושתם
const BODY = ['body', 'dibur', 'seif']
const isNum = v => typeof v === 'number' && Number.isFinite(v)
const inRange = (v, a, b) => (isNum(v) && v >= a && v <= b ? v : undefined)
const oneOf = (v, list) => (typeof v === 'string' && Object.hasOwn(list, v) ? v : undefined)
const RULES = Object.fromEntries(RULE_STYLES)
const RESETS = { none: 1, h1: 1, h2: 1, h3: 1, section: 1 }
const ALIGNS = { right: 1, left: 1, center: 1, justify: 1 }
const FREE_TEXT = /^(numBefore|numAfter|prefix|suffix)$/
/** מחרוזת שמותר לה להיכנס לעיצוב הדף */
const safeText = (v, max = 80) =>
  typeof v === 'string' && v.length <= max && !/[<>{};"'\\()\n]/.test(v) ? v : undefined

const compact = o => {
  for (const k of Object.keys(o)) if (o[k] === undefined || o[k] === null) delete o[k]
  return o
}

/** מראה ← החלק המשותף שבקובץ @param {Record<string, any>} look @param {string} [cover] */
export function styleFromLook(look, cover) {
  const body = {},
    headings = {},
    marks = []
  for (const k of ['font', 'size', 'lh', 'spaceAfter', 'lastCenter', 'num']) body[k] = look['para.body.' + k]
  for (const level of ['1', '2', '3', '4']) {
    const h = {}
    for (const k of ['font', 'size', 'align', 'deco', 'num', 'numBefore', 'numForm', 'numAfter', 'startOn', 'dropTop'])
      h[k] = look[`heading.${level}.${k}`]
    if (Object.keys(compact(h)).length) headings[level] = h
  }
  for (const path of Object.keys(look)) {
    const m = /^mark\.(.+)-(\d+)\.markFmt$/.exec(path)
    if (!m) continue
    const at = `mark.${m[1]}-${m[2]}.`
    marks.push(
      compact({
        role: m[1],
        n: +m[2],
        mark: look[at + 'markFmt'],
        label: look[at + 'labelFmt'],
        reset: look[at + 'reset'],
        ink: look[at + 'markColor'] === 'system'
      })
    )
  }
  return cleanStyle(compact({ v: 1, body: compact(body), headings, marks, rule: look['settings.noteRule'], cover }))
}

/** החלק המשותף ← מראה @param {any} style @returns {Record<string, any>} */
export function lookFromStyle(style) {
  const out = {}
  for (const [k, v] of Object.entries(style.body || {})) {
    if (k === 'num') out['para.body.num'] = v
    else for (const id of BODY) out[`para.${id}.${k}`] = v
  }
  for (const [level, h] of Object.entries(style.headings || {}))
    for (const [k, v] of Object.entries(h)) out[`heading.${level}.${k}`] = v
  for (const m of style.marks || []) {
    const at = `mark.${m.role}-${m.n}.`
    if (m.mark) Object.assign(out, { [at + 'markFmt']: m.mark, [at + 'labelFmt']: m.label || m.mark })
    if (m.reset) out[at + 'reset'] = m.reset
    if (m.ink != null) out[at + 'markColor'] = m.ink ? 'system' : null
  }
  if (style.rule) out['settings.noteRule'] = style.rule
  return out
}

/** בדיקת החלק המשותף: ערך לא מוכר או מחוץ לטווח נחשב חסר @param {any} S @returns {any} */
export function cleanStyle(S) {
  if (!S || typeof S !== 'object' || S.v !== 1) return null
  const out = { v: 1 }
  const B = S.body
  if (B && typeof B === 'object')
    out.body = compact({
      font: safeText(B.font) || undefined,
      size: inRange(B.size, 5, 96),
      lh: inRange(B.lh, 0.8, 4),
      spaceAfter: inRange(B.spaceAfter, 0, 100),
      lastCenter: typeof B.lastCenter === 'boolean' ? B.lastCenter : undefined,
      num: oneOf(B.num, PARA_NUM_FORMATS)
    })
  const H = {}
  for (const level of ['1', '2', '3', '4']) {
    const h = S.headings?.[level]
    if (!h || typeof h !== 'object') continue
    const text = v => (typeof v === 'string' && v.length <= 40 ? v : undefined)
    H[level] = compact({
      font: safeText(h.font) || undefined,
      size: inRange(h.size, 5, 96),
      align: oneOf(h.align, ALIGNS),
      deco: oneOf(h.deco, HEADING_DECOS),
      num: oneOf(h.num, HEADING_FORMATS),
      numBefore: text(h.numBefore),
      numForm: oneOf(h.numForm, NUMBER_FORMS),
      numAfter: text(h.numAfter),
      startOn: ['page', 'odd', 'even', 'none'].includes(h.startOn) ? h.startOn : undefined,
      dropTop: inRange(h.dropTop, 0, 200)
    })
  }
  if (Object.keys(H).length) out.headings = H
  if (Array.isArray(S.marks))
    out.marks = S.marks
      .slice(0, 40)
      .filter(m => typeof m?.role === 'string' && /^[a-z]{1,20}$/.test(m.role) && Number.isInteger(m.n) && m.n >= 0)
      .map(m =>
        compact({
          role: m.role,
          n: m.n,
          mark: oneOf(m.mark, MARK_FORMATS),
          label: oneOf(m.label, MARK_FORMATS),
          reset: oneOf(m.reset, RESETS),
          ink: typeof m.ink === 'boolean' ? m.ink : undefined
        })
      )
  const rule = oneOf(S.rule, RULES)
  if (rule) out.rule = rule
  if (COVER_LOOKS.includes(S.cover)) out.cover = S.cover
  return out
}

/** מה שהתבנית מבקשת ואין ברושם, בעברית. נקרא על הקובץ כמו שהוא, לפני הניקוי @param {any} S @returns {string[]} */
export function missingInStyle(S) {
  if (!S || typeof S !== 'object') return []
  if (S.v !== 1) return ['העיצוב נשמר בגרסה חדשה יותר']
  const out = new Set()
  const check = (v, list, name) => v != null && oneOf(v, list) === undefined && out.add(name)
  check(S.body?.num, PARA_NUM_FORMATS, 'מספור הסעיפים')
  for (const h of Object.values(S.headings || {})) {
    check(h?.deco, HEADING_DECOS, 'עיטור הכותרות')
    check(h?.num, HEADING_FORMATS, 'מספור הכותרות')
  }
  for (const m of Array.isArray(S.marks) ? S.marks : []) check(m?.mark, MARK_FORMATS, 'צורת הציונים')
  check(S.rule, RULES, 'המפריד שלפני ההערות')
  if (S.cover != null && !COVER_LOOKS.includes(S.cover)) out.add('דף השער')
  return [...out]
}

/** @param {any} values @returns {Record<string, any>} */
export function cleanLook(values) {
  const out = {}
  for (const [path, v] of Object.entries(values || {})) {
    if (
      !/^(para|heading|chars|mark|settings)\.[\w-]{1,40}(\.[a-zA-Z]\w{0,30})?$/.test(path) ||
      /\.(constructor|prototype)\b/.test(path)
    )
      continue
    if (v === null || typeof v === 'boolean' || (isNum(v) && Math.abs(v) <= 1000)) out[path] = v
    else if (path.endsWith('.tabs')) {
      if (typeof v === 'string' && /^[\d.:;a-z]{1,200}$/.test(v)) out[path] = v
    } else if (path.endsWith('.edges')) {
      const edges = typeof v === 'string' && formatEdges(parseEdges(v))
      if (edges) out[path] = edges
    } else if (
      FREE_TEXT.test(path.split('.').pop()) ? typeof v === 'string' && v.length <= 40 : safeText(v) !== undefined
    )
      out[path] = v
  }
  return out
}

/** מה שתוכנות רושם שומרות לעצמן בתבנית. של תוכנה אחרת – נשאר כמו שהוא @param {any} app */
export function cleanApp(app) {
  if (!app || typeof app !== 'object' || Array.isArray(app)) return null
  const out = {}
  for (const [name, v] of Object.entries(app))
    if (APP_NAME.test(name) && v && typeof v === 'object' && JSON.stringify(v).length <= APP_MAX) out[name] = v
  return Object.keys(out).length ? out : null
}
/** @param {Record<string, any>} look @param {string} saved @param {any} [art] העיטור של השער: שדה של רושם בלבד */
export const appLook = (look, saved, art) => ({
  [APP]: { v: 1, saved, values: look, ...(art === undefined ? {} : { coverArt: cleanArt(art) }) }
})
/** @param {any} rec השדות של רושם, אם אף תוכנה לא שינתה את התבנית מאז */
const ownApp = rec => {
  const own = rec.app?.[APP]
  return own?.v === 1 && own.saved === rec.saved ? own : null
}

/** המראה שהתבנית מחילה ברושם: השדות המלאים, אם אף תוכנה לא שינתה אותה מאז; אחרת החלק המשותף. null – בלי מראה
 * @param {any} rec @returns {Record<string, any> | null} */
export function lookOfRecord(rec) {
  if (!rec.style) return null
  const own = ownApp(rec),
    look = own ? cleanLook(own.values) : lookFromStyle(rec.style)
  return Object.keys(look).length ? look : null
}

/** דף השער שהתבנית קובעת, או null @param {any} rec @returns {import('./cover.js').CoverStyle | null} */
export function coverOfRecord(rec) {
  if (!rec.style?.cover) return null
  const own = ownApp(rec)
  return { look: rec.style.cover, ...(own && 'coverArt' in own ? { art: cleanArt(own.coverArt) } : {}) }
}
