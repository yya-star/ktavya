// @ts-check
// שדות של פרטי המסמך בתוך הטקסט, כמו ב־Word: שם החיבור, המחבר, שם הקובץ והתאריך. השדה הוא הפניה (xref) שהיעד שלה
// מתחיל ב־@ (doc/fieldids.js), והטקסט שלו נשמר בה ומתעדכן עם שאר ההפניות (doc/targets.js) – לכן כל התצוגות,
// ההדפסה והייצוא מציגים אותו. תאריך: "@date:תבנית" בתבנית של Word, ו־"@date-en:" כששמות החודשים באנגלית.
import { formatPicture } from './datepicture.js'
import { DATE_FIELD, DATE_FIELD_EN, isDateField } from './fieldids.js'
import { documentFields } from './headerfields.js'
import { schema } from './schema.js'
import { docState } from '../ctx/doc.js'

export const LONG_DATE = 'd בMMMM yyyy'
/** היעד בחיבור, השם בתפריט, וההוראה של Word @type {[string, string, string][]} */
export const DOC_FIELDS = [
  ['@title', 'שם החיבור', 'TITLE'],
  ['@author', 'שם המחבר', 'AUTHOR'],
  ['@file', 'שם הקובץ', 'FILENAME']
]
export const HEBREW_DATE = '@hdate'
/** שדה של תאריך או שעה @param {string | null | undefined} to */
export const showsDate = to => !!to && (to === HEBREW_DATE || isDateField(to))

/** מה שהשדה מציג עכשיו. פרט שלא מולא מוצג בשמו, בסוגריים @param {string} to @param {any} meta */
export function docFieldText(to, meta) {
  if (isDateField(to)) return formatPicture(pictureOf(to), new Date(), to.startsWith(DATE_FIELD_EN))
  return documentFields(meta)[to.slice(1)] || '[' + (DOC_FIELDS.find(f => f[0] === to)?.[1] || '') + ']'
}
/** @param {string} to */
const pictureOf = to => to.slice(to.indexOf(':') + 1)
/** @param {string} picture @param {boolean} [english] */
export const dateField = (picture, english = false) => (english ? DATE_FIELD_EN : DATE_FIELD) + picture

/** @param {string} to */
export const docFieldNode = to => schema.nodes.xref.create({ to, show: 'text', cache: docFieldText(to, docState.meta) })

/** ההוראה ב־Word @param {string} to */
export function fieldInstr(to) {
  if (to === HEBREW_DATE) return ` DATE \\@ "${LONG_DATE}" \\h `
  if (isDateField(to)) return ` DATE \\@ "${pictureOf(to).replace(/"/g, '')}" `
  return ` ${DOC_FIELDS.find(f => f[0] === to)?.[2]} \\* MERGEFORMAT `
}

const ENGLISH_NAME =
  /\b(jan(uary)?|feb(ruary)?|mar(ch)?|apr(il)?|may|june?|july?|aug(ust)?|sept?(ember)?|oct(ober)?|nov(ember)?|dec(ember)?|(sun|mon|tues?|wed(nes)?|thu(rs)?|fri|sat(ur)?)(day)?)\b/i

/** השדה שבהוראה של Word, או null כשהטקסט שלו נשאר טקסט. known – הפרטים שבקובץ: כשהם אינם מה שהשדה הציג, הוא היה
 * מתחלף כאן בטקסט אחר
 * @param {string} instr @param {string} shown @param {{ own: boolean, title?: string, author?: string }} known */
export function fieldFromInstr(instr, shown, known) {
  const type = instr.trim().split(/\s+/)[0].toUpperCase()
  if (type === 'DATE' || type === 'TIME') {
    if (/\\h(\s|$)/i.test(instr)) return known.own ? HEBREW_DATE : null
    const picture = /\\@\s*"([^"]+)"/.exec(instr)?.[1] || /\\@\s*(\S+)/.exec(instr)?.[1]
    if (!picture) return null
    // שם של יום או חודש בשפה שאין כאן נשאר טקסט, ולא מתחלף בשם עברי
    const english = ENGLISH_NAME.test(shown)
    return /MMM|ddd/i.test(picture) && !english && !/[א-ת]/.test(shown) ? null : dateField(picture, english)
  }
  const [to] = DOC_FIELDS.find(f => f[2] === type) || []
  if (!to) return null
  const value = { '@title': known.title, '@author': known.author }[to]
  return known.own || (!!value && value.trim() === shown.trim()) ? to : null
}
export const DOC_FIELD_TYPES = ['DATE', 'TIME', ...DOC_FIELDS.map(f => f[2])]
