// @ts-check
// כל העיטורים במקום אחד. קובץ נתונים חדש נוסף לרשימה כאן; רשומה חדשה בקובץ קיים – בלי לגעת בשום מקום אחר
import { BORDERS } from './data/borders.js'
import { CORNERS } from './data/corners.js'
import { DIVIDERS } from './data/dividers.js'
import { FRAMES } from './data/frames.js'
import { GATES } from './data/gates.js'
import { HEADPIECES } from './data/headpieces.js'
import { INITIALS } from './data/initials.js'
import { LOOKS } from './data/looks.js'
import { MEDALLIONS } from './data/medallions.js'
import { TAILPIECES } from './data/tailpieces.js'

/** @type {import('./format.js').Ornament[]} */
export const ORNAMENTS = [
  ...FRAMES,
  ...BORDERS,
  ...GATES,
  ...CORNERS,
  ...HEADPIECES,
  ...TAILPIECES,
  ...DIVIDERS,
  ...MEDALLIONS,
  ...INITIALS,
  ...LOOKS
]
const byId = new Map(ORNAMENTS.map(o => [o.id, o]))

/** @param {string | null | undefined} id @returns {import('./format.js').Ornament | null} */
export const ornament = id => byId.get(id || '') || null

/** העיטורים שמוצעים לבחירה, לפי סוג @param {...import('./format.js').Kind} kinds */
export const ornamentsOf = (...kinds) => ORNAMENTS.filter(o => !o.hidden && kinds.includes(o.kind))

/** המסגרות שמוצעות בגבולות העמוד @returns {import('./format.js').Frame[]} */
export const borderFrames = () =>
  ORNAMENTS.flatMap(o => (o.kind === 'frame' && o.border ? [/** @type {import('./format.js').Frame} */ (o)] : []))
