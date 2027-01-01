// @ts-check
// עיטורים של המשתמש (readsvg.js). הם נשמרים ברשימה שלו (io/useritems.js), והציור נכתב גם בקובץ של כל חיבור שמשתמש בו,
// ולכן החיבור נראה אותו דבר בכל מחשב. המזהה נגזר מהציור: אותו מזהה הוא תמיד אותו ציור
import { hashString } from '../util.js'
import { ornamentProblems } from '../shared/ornaments/format.js'
import { addOwn, ornament } from '../shared/ornaments/registry.js'

/** @typedef {import('../shared/ornaments/format.js').Piece} Piece */
/** @typedef {{ box: [number, number], paths: import('../shared/ornaments/format.js').Stroke[] }} Drawing */

const isOwn = id => /^own-[0-9a-f]+-[0-9a-f]+$/.test(id || '')
/** @param {Drawing} drawing */
const idOf = ({ box, paths }) => {
  const text = JSON.stringify([box, paths])
  return `own-${hashString(text)}-${hashString([...text].reverse().join(''))}`
}

/** @param {string} name @param {Drawing} drawing @returns {Piece} */
function pieceOf(name, { box, paths }) {
  return {
    ...{ id: idOf({ box, paths }), name, group: 'own', kind: /** @type {const} */ ('divider'), motif: true },
    // ציור רחב תופס חלק גדול מהשורה, וציור גבוה נשאר נמוך
    wide: Math.round(Math.min(0.6, Math.max(0.03, (0.14 * box[0]) / box[1])) * 1000) / 1000,
    box,
    paths
  }
}
/** עיטור מהרשימה או מקובץ של חיבור: נבדק כמו כל עיטור, ורק אז נרשם @param {string} name @param {any} data
 * @returns {Piece | null} */
export function useOwn(name, data) {
  if (!Array.isArray(data?.box) || !Array.isArray(data.paths)) return null
  const rec = pieceOf(name, { box: data.box, paths: data.paths })
  if (ornamentProblems({ ...rec, name: 'עיטור', group: 'lines' }).length) return null
  addOwn(rec)
  return rec
}
/** העיטורים של המשתמש שבחיבור, לכתיבה בקובץ שלו @param {import('prosemirror-model').Node} doc
 * @returns {{ name: string, box: [number, number], paths: import('../shared/ornaments/format.js').Stroke[] }[] | null} */
export function ownIn(doc) {
  const ids = new Set()
  doc.descendants(n => {
    if (n.type.name === 'divider') ids.add(n.attrs.kind)
    if (n.attrs.art) for (const k of ['head', 'tail']) ids.add(n.attrs.art[k])
    return !n.isTextblock
  })
  const out = [...ids].flatMap(id => {
    const rec = isOwn(id) && ornament(id)
    return rec && rec.kind !== 'frame' ? [{ name: rec.name, box: rec.box, paths: rec.paths }] : []
  })
  return out.length ? out : null
}
/** העיטורים שבקובץ של חיבור @param {any} list @returns {boolean} האם כולם נקראו */
export const useAllOwn = list =>
  list == null || (Array.isArray(list) && list.every(x => useOwn(String(x?.name || 'עיטור'), x)))
