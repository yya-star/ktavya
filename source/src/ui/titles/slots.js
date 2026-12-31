// @ts-check
// בחירת העיטור לכל מקום בדף השער: מסגרת, ראש וסיום. הרשימות באות מהספרייה, ולכן עיטור חדש מופיע כאן מעצמו
import { openingOf, ornamentShapes, pieceSize } from '../../ornaments/compose.js'
import { ornamentsOf } from '../../ornaments/registry.js'
import { shapesMarkup, svgOf } from '../../ornaments/svg.js'
import { FRAME_KINDS, HEAD_KINDS, TAIL_KINDS } from '../../ornaments/titleart.js'
import { el } from '../../util.js'

/** @typedef {'frame' | 'head' | 'tail'} Slot */
/** @type {[Slot, string, readonly import('../../ornaments/format.js').Kind[]][]} */
const SLOTS = [
  ['frame', 'מסגרת', FRAME_KINDS],
  ['head', 'עיטור בראש', HEAD_KINDS],
  ['tail', 'עיטור בסיום', TAIL_KINDS]
]
const PAGE = { x: 0, y: 0, w: 84, h: 118 } // מ״מ: עמוד קטן, כדי שפרטי המסגרת ייראו גם בגודל של אריח

/** @param {import('../../ornaments/format.js').Ornament} rec */
function picture(rec) {
  if (rec.kind !== 'frame' && !FRAME_KINDS.includes(/** @type {any} */ (rec.kind))) {
    const size = pieceSize(rec, 70, 1)
    return svgOf(size.w, size.h, shapesMarkup(ornamentShapes(rec, { x: 0, y: 0, ...size }), { min: 0.5 }))
  }
  const thick = rec.size || 0,
    { x, y, w, h } = openingOf(rec, PAGE, thick),
    lines = [0.3, 0.42, 0.7].map(
      at => `<path d="M${x + w * 0.3} ${y + h * at}H${x + w * 0.7}" stroke="#bbb" stroke-width="2.5"/>`
    )
  return svgOf(PAGE.w, PAGE.h, lines.join('') + shapesMarkup(ornamentShapes(rec, PAGE, thick), { min: 0.7 }))
}

/** @param {(slot: Slot, id: string | null) => void} onPick
 * @returns {{ el: HTMLElement, show: (art: any) => void }} show – מסמן את הבחירה לפי העיטור */
export function slotPicker(onPick) {
  let slot = SLOTS[0],
    /** @type {any} */
    now = null
  const tiles = el('div', { class: 'tg-tiles', role: 'group' }),
    tabs = SLOTS.map(s => el('button', { type: 'button', class: 'tg-slot', onclick: () => ((slot = s), draw()) }, s[1]))
  function draw() {
    const [key, name, kinds] = slot
    tabs.forEach((b, i) => b.setAttribute('aria-pressed', String(SLOTS[i] === slot)))
    tiles.setAttribute('aria-label', name)
    tiles.classList.toggle('pieces', key !== 'frame')
    tiles.replaceChildren(
      ...[null, ...ornamentsOf(...kinds)].map(rec =>
        el('button', {
          ...{ type: 'button', class: 'tg-tile', title: rec?.name || 'בלי', 'aria-label': rec?.name || 'בלי' },
          ...{ 'data-id': rec?.id || '', onclick: () => onPick(key, rec?.id || null) },
          ...(rec ? { html: picture(rec) } : {})
        })
      )
    )
    tiles.firstElementChild?.append('בלי')
    mark()
  }
  function mark() {
    for (const b of /** @type {Iterable<HTMLElement>} */ (tiles.children))
      b.setAttribute('aria-pressed', String((now?.[slot[0]] || '') === b.dataset.id))
    /** @type {HTMLElement | null} */
    const on = tiles.querySelector('[aria-pressed=true]')
    if (on) tiles.scrollTop = on.offsetTop - tiles.offsetTop - 40
  }
  draw()
  return {
    el: el('div', { class: 'tg-slots' }, el('div', { class: 'tg-slot-row', role: 'group' }, ...tabs), tiles),
    show(art) {
      now = art
      mark()
    }
  }
}
