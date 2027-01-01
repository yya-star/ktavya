// @ts-check
// הגלריה של סגנונות הגבול בחלון "גבולות עמוד": עמודים קטנים עם אותו ציור כמו בחיבור, מחולקים לקבוצות (ui/gallery.js)
import { BORDER, BORDER_STYLES } from '../../doc/pagedecor.js'
import { borderSvg } from '../../layout/decor/border.js'
import { GROUPS } from '../../shared/ornaments/format.js'
import { borderFrames, ornament } from '../../shared/ornaments/registry.js'
import { el } from '../../util.js'
import { gallery } from '../gallery.js'

const PAGE = { w: 88, h: 112 }
const BOX = { ...PAGE, top: 0, right: 0, bottom: 0, left: 0, headTop: 0, footBottom: 0 }
const DIST = { t: 4, r: 4, b: 4, l: 4 }

/** @returns {import('../gallery.js').Shelf[]} */
function shelves() {
  const all = borderFrames(),
    cards = list => list.map(([id, name]) => ({ id, name, draw: () => thumbnail(id) })),
    own = list => cards(list.map(o => [o.id, o.name]))
  return [
    { id: 'plain', name: 'קווים פשוטים', cards: cards(BORDER_STYLES) },
    ...GROUPS.map(([id, name]) => ({
      ...{ id, name: id === 'lines' ? 'קווים ופינות' : name },
      cards: own(all.filter(o => o.kind === 'frame' && o.group === id))
    })),
    { id: 'corner', name: 'פינות בלבד', cards: own(all.filter(o => o.kind === 'corner')) }
  ]
}

/** העובי שמוצע כשבוחרים מסגרת: ציור מלא פרטים צריך מקום @param {string} style בנקודות */
export const usualWidth = style => ((ornament(style)?.size || 0) >= 8 && ornament(style)?.kind === 'frame' ? 22 : 15)

/** @param {string} style */
function thumbnail(style) {
  const width = ornament(style) ? 8 : 1.5,
    page = el('span', { class: 'bgl-page' })
  page.innerHTML = borderSvg({ ...BORDER, style, width, dist: DIST }, BOX)
  return page
}

/** @param {string} value הסגנון הנוכחי @param {(style: string) => void} on */
export function borderGallery(value, on) {
  const all = shelves(),
    made = gallery({
      ...{ shelves: all, value, onPick: on, lazy: true, look: 'borders', label: 'סגנון' },
      only: all.find(s => s.cards.some(c => c.id === value))?.id
    })
  // החלון עוד לא על המסך: הגלילה אל הנבחר מחכה לו
  requestAnimationFrame(made.reveal)
  return made.el
}
