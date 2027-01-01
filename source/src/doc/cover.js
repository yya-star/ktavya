// @ts-check
// דפי השער שבחיבור: איזה מהם הוא השער של הספר, ואיפה הוא. משותף לפקודות, לגלריה ולתבניות העימוד
import { cleanArt } from '../shared/ornaments/titleart.js'
import { schema } from './schema.js'

/** צורות של שער. דף הקדשה, שער פנימי ועמוד ריק הם דפים אחרים, ולא השער */
export const COVER_LOOKS = ['plain', 'frame', 'gate', 'full']
/** @param {string} look */
export const isCover = look => COVER_LOOKS.includes(look)

/** @typedef {{ node: import('prosemirror-model').Node, pos: number }} Page */
/** הדף שהמקום בתוכו: שער, הקדשה או עמוד ריק @param {import('prosemirror-model').ResolvedPos} at @returns {Page | null} */
export function pageAround(at) {
  for (let d = at.depth; d > 0; d--)
    if (at.node(d).type === schema.nodes.title_page) return { node: at.node(d), pos: at.before(d) }
  return null
}

/** השער של החיבור, או null. בחיבור ישן עם כמה שערים – זה שהמקום בתוכו. דף הקדשה או עמוד ריק אינם שער
 * @param {import('prosemirror-model').Node} doc @param {import('prosemirror-model').ResolvedPos} at @returns {Page | null} */
export function findCover(doc, at) {
  const around = pageAround(at)
  if (around && isCover(around.node.attrs.look)) return around
  /** @type {Page | null} */
  let found = null
  doc.forEach((node, pos) => {
    if (!found && node.type === schema.nodes.title_page && isCover(node.attrs.look)) found = { node, pos }
  })
  return found
}

/** העיצוב של השער כמו שהוא נשמר בתבנית עימוד. art: null – בלי עיטור; undefined – לא ידוע (תבנית ישנה או מתוכנה אחרת)
 * @typedef {{ look: string, art?: import('../shared/ornaments/titleart.js').TitleArt | null }} CoverStyle */
/** @param {Page | null} page @returns {CoverStyle | undefined} */
export const coverStyle = page =>
  page ? { look: page.node.attrs.look, art: cleanArt(page.node.attrs.art) } : undefined
