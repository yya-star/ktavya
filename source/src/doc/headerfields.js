// @ts-check
// הערכים של השדות בכותרות שלא תלויים בעמוד: שם החיבור, המחבר, הקובץ והתאריך (doc/headerzones.js)
import { docState } from '../ctx/doc.js'
import { authorName } from './author.js'
import { propsOf } from './docprops.js'
import { authorOf } from './headerzones.js'
import { hebrewDate } from './hebrewdate.js'

/** @type {Record<'date' | 'time', Intl.DateTimeFormatOptions>} */
const FORMATS = {
  date: { day: 'numeric', month: 'long', year: 'numeric' },
  time: { timeStyle: 'short' }
}
/** @type {Map<string, Intl.DateTimeFormat>} */
const formatters = new Map()
/** @param {'date' | 'time'} kind @param {Date} when */
function formatWhen(kind, when) {
  let f = formatters.get(kind)
  if (!f) formatters.set(kind, (f = new Intl.DateTimeFormat('he-IL', FORMATS[kind])))
  return f.format(when)
}

/** שם הקובץ השמור, ובחיבור שעוד לא נשמר – השם שלו @param {any} meta */
function fileOf(meta) {
  const { tab } = docState
  return (tab?.meta === meta && tab?.fileName) || meta.title || ''
}

/** @param {any} meta @returns {Record<string, string>} */
export function documentFields(meta) {
  const now = new Date()
  return {
    title: meta.title || '',
    author: authorOf(meta) || (propsOf(meta).anonymous ? '' : authorName()),
    file: fileOf(meta),
    date: formatWhen('date', now),
    hdate: hebrewDate(now),
    time: formatWhen('time', now)
  }
}
