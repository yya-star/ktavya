// @ts-check
// המאפיינים של רשימה שנוספו לסכמה, והצורה שלהם ב־HTML (להעתקה ולהדבקה)
import { late } from './lateattrs.js'
import { cleanLevels } from './listformat.js'

/** levels – התבנית של כל רמה (doc/listformat.js), null = לפי kind או תבליט רגיל. base – הרמה שבה הרשימה מתחילה, כשהיא
 * המשך של רשימה מרובת רמות. tight – אחריה באה רשימה שנחתכה ממנה, ולכן אין רווח ביניהן */
export const LIST_ATTRS = late(['ordered_list', 'bullet_list'], {
  levels: { default: null },
  base: { default: 0 },
  tight: { default: false }
})

/** @param {any} a */
export const listData = a => ({
  ...(a.levels ? { 'data-levels': JSON.stringify(cleanLevels(a.levels)) } : {}),
  ...(a.base ? { 'data-base': String(a.base) } : {}),
  ...(a.cont ? { 'data-cont': '1' } : {}),
  ...(a.tight ? { 'data-tight': '1', style: 'margin-bottom:0' } : {})
})

/** @param {HTMLElement} dom */
export function parseList(dom) {
  let levels = null
  try {
    levels = cleanLevels(JSON.parse(dom.dataset.levels || 'null'))
  } catch {}
  return { levels, base: Math.max(0, Math.min(8, Number(dom.dataset.base) || 0)), tight: dom.dataset.tight === '1' }
}
