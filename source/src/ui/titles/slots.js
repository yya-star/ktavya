// @ts-check
// בחירת העיטור לכל מקום בדף השער: מסגרת, ראש וסיום. הרשימות באות מהספרייה, ולכן עיטור חדש מופיע כאן מעצמו
import { openingOf, ornamentShapes, pieceSize } from '../../shared/ornaments/compose.js'
import { ornamentsOf } from '../../shared/ornaments/registry.js'
import { shapesMarkup, svgOf } from '../../shared/ornaments/svg.js'
import { FRAME_KINDS, HEAD_KINDS, TAIL_KINDS } from '../../shared/ornaments/titleart.js'
import { el } from '../../util.js'
import { flat, gallery } from '../gallery.js'
import { ownBar, ownOrnaments } from '../ownornaments.js'
import { translateText } from '../i18n/translate.js'

/** @typedef {'frame' | 'head' | 'tail'} Slot */
/** @type {[Slot, string, readonly import('../../shared/ornaments/format.js').Kind[]][]} */
const SLOTS = [
  ['frame', 'מסגרת', FRAME_KINDS],
  ['head', 'עיטור בראש', HEAD_KINDS],
  ['tail', 'עיטור בסיום', TAIL_KINDS]
]
const PAGE = { x: 0, y: 0, w: 84, h: 118 } // מ״מ: עמוד קטן, כדי שפרטי המסגרת ייראו גם בגודל של אריח

/** @param {string} html */
const drawn = html => el('span', { class: 'tg-tile', html })
/** @param {import('../../shared/ornaments/format.js').Ornament} rec */
function picture(rec) {
  if (rec.kind !== 'frame' && !FRAME_KINDS.includes(/** @type {any} */ (rec.kind))) {
    const size = pieceSize(rec, 70, 1)
    return drawn(svgOf(size.w, size.h, shapesMarkup(ornamentShapes(rec, { x: 0, y: 0, ...size }), { min: 0.5 })))
  }
  const thick = rec.size || 0,
    { x, y, w, h } = openingOf(rec, PAGE, thick),
    lines = [0.3, 0.42, 0.7].map(
      at => `<path d="M${x + w * 0.3} ${y + h * at}H${x + w * 0.7}" stroke="#bbb" stroke-width="2.5"/>`
    )
  return drawn(svgOf(PAGE.w, PAGE.h, lines.join('') + shapesMarkup(ornamentShapes(rec, PAGE, thick), { min: 0.7 })))
}

/** @param {(slot: Slot, id: string | null) => void} onPick
 * @returns {{ el: HTMLElement, show: (art: any) => void }} show – מסמן את הבחירה לפי העיטור */
export function slotPicker(onPick) {
  let slot = SLOTS[0],
    /** @type {any} */
    now = null
  const tiles = gallery({ shelves: [], look: 'tiles', label: 'עיטור', onPick: id => pick(id) }),
    tabs = SLOTS.map(s => el('button', { type: 'button', class: 'tg-slot', onclick: () => ((slot = s), draw()) }, s[1]))
  const own = ownBar({
    now: () => now?.[slot[0]],
    changed: added => {
      if (added) pick(added)
      draw()
    }
  })
  /** @param {string} id */
  function pick(id) {
    onPick(slot[0], id || null)
    own.show()
  }
  function draw() {
    const [key, name, kinds] = slot
    tabs.forEach((b, i) => b.setAttribute('aria-pressed', String(SLOTS[i] === slot)))
    tiles.list.setAttribute('aria-label', name)
    tiles.el.classList.toggle('pieces', key !== 'frame')
    own.el.hidden = key === 'frame'
    tiles.fill(
      flat([
        { id: '', name: 'בלי', draw: () => translateText('בלי') || 'בלי' },
        ...[...(key === 'frame' ? [] : ownOrnaments()), ...ornamentsOf(...kinds)].map(rec => ({
          id: rec.id,
          name: rec.name,
          draw: () => picture(rec)
        }))
      ])
    )
    mark()
  }
  function mark() {
    tiles.mark(now?.[slot[0]] || '')
    tiles.reveal()
    own.show()
  }
  draw()
  return {
    el: el('div', { class: 'tg-slots' }, el('div', { class: 'tg-slot-row', role: 'group' }, ...tabs), tiles.el, own.el),
    show(art) {
      now = art
      mark()
    }
  }
}
