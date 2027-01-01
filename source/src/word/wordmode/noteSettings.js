// @ts-check
// הגדרות ההערות של מסמך Word: צורת המספר, המספר הראשון, התחלה מחדש ומקום ההערות (w:footnotePr, w:endnotePr).
// בשמירה נכתב רק מה ששונה ברושם, בכל המקטעים; כל השאר נשאר כמו בקובץ. מה שגם העורך סופר לפיו יושב בסוג ההערות
// (meta.systems), ומה שיש רק ב־Word – ב־meta.word.notes, ולכן אינו עובר לחיבור רושם.
import { strToU8 } from 'fflate'
import { setStart, startOf } from '../../doc/notenumbers.js'
import { wordFormat } from '../../io/export/docxnoteprops.js'
import { addSettings } from './parts.js'
import { eachSection } from './sections.js'

/** @typedef {'foot' | 'end'} Role */
/** @typedef {{ fmt: string, start: number, restart: string, pos: string }} NoteSettings */

/** @type {Role[]} */
const ROLES = ['foot', 'end']
const PLACE = { foot: 'pageBottom', end: 'docEnd' }
// הסדר ש־Word דורש
const TAGS = /** @type {const} */ ({ pos: 'pos', fmt: 'numFmt', start: 'numStart', restart: 'numRestart' })

const systemOf = (/** @type {any} */ meta, /** @type {Role} */ role) => meta.systems.find(s => s.role === role)

/** @param {any} meta @param {Role} role @returns {NoteSettings} */
export function noteSettings(meta, role) {
  const sys = systemOf(meta, role),
    { page, pos } = meta.word.notes?.[role] || {}
  return {
    fmt: sys?.markFmt || 'num',
    start: startOf(sys),
    restart: sys?.reset === 'section' ? 'eachSect' : page ? 'eachPage' : 'continuous',
    pos: pos || PLACE[role]
  }
}
/** מה שבקובץ, להשוואה בשמירה. בטיוטה מגרסה קודמת – לפני השינוי הראשון @param {any} meta */
function remember(meta) {
  meta.word.notesWere ||= Object.fromEntries(ROLES.map(role => [role, noteSettings(meta, role)]))
}
/** @param {any} meta @param {Role} role @param {{ restart: string, pos: string }} value */
function keep(meta, role, { restart, pos }) {
  meta.word.notes = { ...meta.word.notes, [role]: { page: restart === 'eachPage', pos } }
}

/** בפתיחה, אחרי שסוגי ההערות קיבלו את המספור של הקובץ @param {any} meta @param {any} found readNoteProps */
export function startNoteSettings(meta, found) {
  for (const role of ROLES) if (found?.[role]) keep(meta, role, found[role])
  if (found?.end?.implied) meta.word.notes.end.implied = true
  remember(meta)
}
/** סוג ההערות כמו שהוא בעימוד ובחיבור של רושם: צורת המספר שבאה רק מברירת המחדל של Word להערות סיום אינה עוברת לשם
 * @param {any} meta @param {any} sys */
export const bookNumbers = (meta, sys) =>
  sys.role === 'end' && meta.word?.notes?.end.implied ? { ...sys, markFmt: 'num', labelFmt: 'num' } : sys

/** @param {any} meta @param {Role} role @param {NoteSettings} value */
export function setNoteSettings(meta, role, value) {
  const now = noteSettings(meta, role)
  if (Object.keys(now).every(key => now[key] === value[key])) return
  remember(meta)
  const own = systemOf(meta, role)
  for (const sys of meta.systems.filter(s => s === own || s.series === own.id)) {
    if (sys.markFmt !== value.fmt) sys.markFmt = sys.labelFmt = value.fmt
    setStart(sys, value.start)
    sys.reset = value.restart === 'eachSect' ? 'section' : 'none'
  }
  keep(meta, role, value)
}

/** קובע ערכים בתוך w:footnotePr או w:endnotePr @param {string} xml @param {[string, string][]} values */
function setValues(xml, values) {
  let whole = xml.replace(/^(<w:\w+)([^>]*?)\s*\/>$/, '$1$2></w:PR>')
  if (whole !== xml) whole = whole.replace('</w:PR>', `</${/^<(w:\w+)/.exec(xml)?.[1]}>`)
  const order = Object.values(TAGS)
  for (const [tag, value] of values) {
    whole = whole.replace(new RegExp(`<w:${tag}\\b[^>]*?(?:/>|>\\s*</w:${tag}>)`), '')
    const before = order.slice(0, order.indexOf(/** @type {any} */ (tag))).join('|') || 'none'
    whole = whole.replace(
      new RegExp(`^<w:\\w+\\b[^>]*>(?:\\s*<w:(?:${before})\\b[^>]*?(?:/>|>\\s*</w:(?:${before})>))*`),
      start => `${start}<w:${tag} w:val="${value}"/>`
    )
  }
  return whole
}
/** משנה את האלמנט, או מוסיף אותו במקום שלו @param {string} xml @param {string} name @param {[string, string][]} values
 * @param {(xml: string) => number} place */
function patch(xml, name, values, place) {
  const own = new RegExp(`<w:${name}\\b[^>]*?(?:/>|>[\\s\\S]*?</w:${name}>)`)
  if (own.test(xml)) return xml.replace(own, old => setValues(old, values))
  const at = place(xml)
  return xml.slice(0, at) + setValues(`<w:${name}/>`, values) + xml.slice(at)
}
/** במאפייני מקטע: אחרי ההפניות לכותרות, והערות השוליים לפני הערות הסיום @param {string} xml */
const inSection = xml =>
  /^<w:sectPr\b[^>]*>(?:\s*<w:(headerReference|footerReference|footnotePr)\b[^>]*?(?:\/>|>[\s\S]*?<\/w:\1>))*/.exec(
    xml
  )?.[0].length || 0
const AFTER =
  /<w:(?:endnotePr|compat|docVars|rsids|attachedSchema|themeFontLang|clrSchemeMapping|doNotIncludeSubdocsInStats|doNotAutoCompressPictures|forceUpgrade|captions|readModeInkLockDown|smartTagType|shapeDefaults|doNotEmbedSmartTags|decimalSymbol|listSeparator)\b|<(?!w:|\/|\?|!)[\w]+:|<\/w:settings>/
const inSettings = (/** @type {string} */ xml) => {
  const open = /<w:settings\b[^>]*>/.exec(xml),
    from = open ? open.index + open[0].length : 0
  return from + Math.max(0, xml.slice(from).search(AFTER))
}

/** @param {{ files: Record<string, Uint8Array>, text: (name: string) => string | null, meta: any }} o files משתנה במקום */
export function patchNoteSettings({ files, text, meta }) {
  const were = meta.word.notesWere
  if (!were) return
  for (const role of ROLES) {
    const now = noteSettings(meta, role),
      name = role + 'notePr',
      /** @type {[string, string][]} */
      values = [],
      moved = now.pos !== were[role].pos
    for (const key of /** @type {(keyof NoteSettings)[]} */ (Object.keys(TAGS)))
      if (now[key] !== were[role][key]) values.push([TAGS[key], key === 'fmt' ? wordFormat(now.fmt) : String(now[key])])
    if (!values.length) continue
    let xml = text('word/document.xml') || ''
    if (!/<w:sectPr\b/.test(xml)) xml = xml.replace(/(?=<\/w:body>(?![\s\S]*<\/w:body>))/, '<w:sectPr></w:sectPr>')
    files['word/document.xml'] = strToU8(eachSection(xml, section => patch(section, name, values, inSection)))
    if (!moved) continue
    // את המקום של הערות הסיום Word קורא מהגדרות המסמך ולא מהמקטע
    addSettings({ files, text })
    const settings = (text('word/settings.xml') || '').replace(/(<w:settings\b[^>]*?)\s*\/>\s*$/, '$1></w:settings>')
    files['word/settings.xml'] = strToU8(patch(settings, name, [['pos', now.pos]], inSettings))
  }
}
