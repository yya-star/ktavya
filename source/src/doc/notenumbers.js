// @ts-check
// המספור של סוג הערות (meta.systems): מתי הוא מתחיל מחדש, המספר הראשון, והמקום של ההערות. אותם ערכים בחלון
// "הערות שוליים והערות סוף" ובהגדרות סוגי ההערות. הספירה עצמה – computeNumbering ב־editor/plugins.js.
import { ensureSystemsAssigned } from './model.js'

/** @type {Array<[string, string]>} */
export const RESETS = [
  ['none', 'רציף בכל החיבור'],
  ['h1', 'מתחיל מחדש בכל כותרת 1'],
  ['h2', 'מתחיל מחדש בכל כותרת 2'],
  ['h3', 'מתחיל מחדש בכל כותרת 3'],
  ['section', 'מתחיל מחדש בכל מקטע']
]
/** המספר הראשון, תמיד ערך סביר @param {any} sys @returns {number} */
export const startOf = sys => (Number.isInteger(sys?.start) && sys.start > 1 && sys.start < 10000 ? sys.start : 1)
/** 1 לא נכתב לקובץ @param {any} sys @param {number | null} n */
export function setStart(sys, n) {
  const start = startOf({ start: n })
  if (start > 1) sys.start = start
  else delete sys.start
}

const sectionOf = (L, id) => L.sections.find(s => s.systems?.includes(id))
/** @param {any} meta @param {string} id @returns {string} */
export const placeOf = (meta, id) => sectionOf(meta.layout, id)?.position || 'bottom'
/** איך סוג ההערות נכתב ב־Word: מה שבעמוד (גם ביאורים וכותרות צד) בהערות שוליים, ומה שבסוף החיבור בהערות סיום
 * @param {any} meta @param {any} sys @returns {'footnote' | 'endnote'} */
export const wordKind = (meta, sys) =>
  sys?.role === 'end' || (sys && placeOf(meta, sys.id) === 'end') ? 'endnote' : 'footnote'
/** ההערות עוברות לתחתית העמוד או לסוף. מדור שיש בו גם סוגים אחרים נחלק, והאחרים נשארים במקומם
 * @param {any} meta @param {any} sys @param {string} position */
export function setPlace(meta, sys, position) {
  ensureSystemsAssigned(meta)
  const L = meta.layout,
    from = sectionOf(L, sys.id)
  if (from.position === position) return
  if (from.systems.length === 1) {
    from.position = position
    return
  }
  from.systems = from.systems.filter(id => id !== sys.id)
  L.sections.push({
    ...from,
    id: 'x' + Math.random().toString(36).slice(2, 6),
    title: sys.name,
    systems: [sys.id],
    position
  })
}
