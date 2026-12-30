// @ts-check
// ברירת המחדל של מסמך חדש: הסגנונות, מידות העמוד והשוליים והכותרות העליונות והתחתונות של חיבור שנבחר, והגופן שנקבע
// בחלון הגופן. הכול נשמר בהעדפה אחת (prefs.newDocDesign) וחל על מסמך רגיל חדש; תבנית תורנית שנבחרה נשארת כמו שהיא
import { userPrefs } from '../ctx/prefs.js'
import { cleanLook, setDocumentFont } from './defaultfont.js'
import { cleanStyleRecord, cleanStyles } from './stylesafe.js'

/** @typedef {{ styles?: any, page?: any, headers?: any, font?: import('./defaultfont.js').FontLook }} Design */
export const PAGE_KEYS = [
  'size',
  'w',
  'h',
  'top',
  'bottom',
  'inner',
  'outer',
  'mirror',
  'gutter',
  'headerEdge',
  'footerEdge',
  'edgesOwn'
]
const HEADER_KEYS = [
  ...['header', 'headerText', 'headerRule', 'headerGap', 'footerGap', 'pageNum', 'pageNumFmt', 'pageNumOrn'],
  ...['pageNumChap', 'pageNumSep', 'firstPage'],
  ...['hfFont', 'hfSize', 'hfZones', 'hdrDiffOddEven', 'hdrFirst', 'hdrOdd', 'hdrEven']
]
const pick = (o, keys) =>
  structuredClone(Object.fromEntries(keys.filter(k => o?.[k] !== undefined).map(k => [k, o[k]])))
const isNum = v => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1000

/** @returns {Design} */
export const newDocDesign = () => userPrefs.prefs?.newDocDesign || {}
/** @param {Design | null} design */
function save(design) {
  userPrefs.prefs.newDocDesign = design && Object.keys(design).length ? design : null
  userPrefs.savePrefs()
}

/** @param {any} meta @param {{ styles: boolean, page: boolean, headers: boolean }} what */
export function saveNewDocDesign(meta, what) {
  const { font, ...rest } = newDocDesign()
  save({
    ...rest,
    // הגופן שנקבע לבדו כלול בסגנונות שנשמרים עכשיו
    ...(what.styles ? { styles: cleanStyles(meta.styles) } : font ? { font } : {}),
    ...(what.page ? { page: pick(meta.layout.page, PAGE_KEYS) } : {}),
    ...(what.headers ? { headers: pick(meta.layout.page, HEADER_KEYS) } : {})
  })
}
/** הדף והשוליים בלבד (ui/dialogs/pagesetup.js); null – חזרה לברירת המחדל של רושם @param {any} page */
export function saveNewDocPage(page) {
  const { page: old, ...rest } = newDocDesign()
  save(page ? { ...rest, page: pick(page, PAGE_KEYS) } : rest)
}
/** @param {import('./defaultfont.js').FontLook} font */
export const saveNewDocFont = font => save({ ...newDocDesign(), font: cleanLook(font) })
export const clearNewDocDesign = () => save(null)

/** @param {any} meta @param {boolean} plain מסמך רגיל בפריסת הדפסה: העמוד והכותרות חלים רק עליו */
export function applyNewDocDesign(meta, plain) {
  const { styles, page, headers, font } = newDocDesign()
  if (styles) {
    const own = cleanStyles(styles)
    for (const group of ['para', 'heading'])
      for (const [id, st] of Object.entries(own[group] || {}))
        meta.styles[group][id] = cleanStyleRecord(st, meta.styles[group][id] || meta.styles.para.body)
    Object.assign(meta.styles.chars, own.chars)
    if (own.wchars) meta.styles.wchars = own.wchars
  }
  if (font) setDocumentFont(meta, font)
  if (plain && page && ['w', 'h', 'top', 'bottom', 'inner', 'outer'].every(k => isNum(page[k])))
    if (page.w - page.inner - page.outer - (page.gutter || 0) >= 30 && page.h - page.top - page.bottom >= 30)
      Object.assign(meta.layout.page, pick(page, PAGE_KEYS))
  if (plain && headers) Object.assign(meta.layout.page, pick(headers, HEADER_KEYS))
  return meta
}
