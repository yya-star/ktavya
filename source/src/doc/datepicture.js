// @ts-check
// תבנית תאריך של Word (המתג ‎\@ בשדה DATE): ימים, חודשים, שנים ושעות באותיות קבועות, וכל השאר נכתב כמו שהוא.

const TOKEN = /'[^']*'|[dD]{1,4}|M{1,4}|[yY]{1,4}|H{1,2}|h{1,2}|m{1,2}|s{1,2}|am\/pm|AM\/PM/g
const pad = n => String(n).padStart(2, '0')

/** @type {Map<string, Intl.DateTimeFormat>} */
const formats = new Map()
/** @param {string} locale @param {Intl.DateTimeFormatOptions} options @param {Date} when */
function named(locale, options, when) {
  const key = locale + JSON.stringify(options)
  let f = formats.get(key)
  if (!f) formats.set(key, (f = new Intl.DateTimeFormat(locale, options)))
  return f.format(when)
}

/** @param {string} picture @param {Date} when @param {boolean} [english] שמות הימים והחודשים באנגלית */
export function formatPicture(picture, when, english = false) {
  const locale = english ? 'en-GB' : 'he-IL',
    hour = when.getHours()
  /** @type {Record<string, () => string | number>} */
  const values = {
    d: () => when.getDate(),
    dd: () => pad(when.getDate()),
    ddd: () => named(locale, { weekday: 'short' }, when),
    dddd: () => named(locale, { weekday: 'long' }, when),
    M: () => when.getMonth() + 1,
    MM: () => pad(when.getMonth() + 1),
    MMM: () => named(locale, { month: 'short' }, when),
    MMMM: () => named(locale, { month: 'long' }, when),
    H: () => hour,
    HH: () => pad(hour),
    h: () => hour % 12 || 12,
    hh: () => pad(hour % 12 || 12),
    m: () => when.getMinutes(),
    mm: () => pad(when.getMinutes()),
    s: () => when.getSeconds(),
    ss: () => pad(when.getSeconds()),
    'am/pm': () => (hour < 12 ? 'AM' : 'PM')
  }
  return picture.replace(TOKEN, token => {
    if (token[0] === "'") return token.slice(1, -1)
    if (/^y/i.test(token)) return token.length > 2 ? String(when.getFullYear()) : pad(when.getFullYear() % 100)
    return String(values[token.length === 5 ? 'am/pm' : token.replace(/D/g, 'd')]())
  })
}
