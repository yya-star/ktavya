// @ts-check
// הגלריה של סגנונות הגבול בחלון "גבולות עמוד": עמודים קטנים עם אותו ציור כמו בחיבור, מחולקים לקבוצות. הציורים נבנים רק
// כשפותחים את הקבוצה שלהם
import { BORDER, BORDER_STYLES } from '../../doc/pagedecor.js'
import { borderSvg } from '../../layout/decor/border.js'
import { GROUPS } from '../../ornaments/format.js'
import { borderFrames, ornament } from '../../ornaments/registry.js'
import { el } from '../../util.js'

const PAGE = { w: 88, h: 112 }
const BOX = { ...PAGE, top: 0, right: 0, bottom: 0, left: 0, headTop: 0, footBottom: 0 }
const DIST = { t: 4, r: 4, b: 4, l: 4 }

/** @typedef {{ id: string, name: string, styles: [string, string][] }} Shelf */
/** @returns {Shelf[]} */
function shelves() {
  const all = borderFrames(),
    names = list => list.map(o => /** @type {[string, string]} */ ([o.id, o.name])),
    frames = group => names(all.filter(o => o.kind === 'frame' && o.group === group))
  return [
    { id: 'plain', name: 'קווים פשוטים', styles: BORDER_STYLES },
    ...GROUPS.map(([id, name]) => ({ id, name: id === 'lines' ? 'קווים ופינות' : name, styles: frames(id) })),
    { id: 'corner', name: 'פינות בלבד', styles: names(all.filter(o => o.kind === 'corner')) }
  ].filter(s => s.styles.length)
}

/** העובי שמוצע כשבוחרים מסגרת: ציור מלא פרטים צריך מקום @param {string} style בנקודות */
export const usualWidth = style => ((ornament(style)?.size || 0) >= 8 && ornament(style)?.kind === 'frame' ? 22 : 15)

/** @param {string} style */
function thumbnail(style) {
  const width = ornament(style) ? 8 : 1.5,
    page = el('span', { class: 'bgl-page', 'aria-hidden': 'true' })
  page.innerHTML = borderSvg({ ...BORDER, style, width, dist: DIST }, BOX)
  return page
}

/** @param {string} value הסגנון הנוכחי @param {(style: string) => void} on */
export function borderGallery(value, on) {
  const all = shelves(),
    grid = el('div', { class: 'bgl-grid', role: 'radiogroup', 'aria-label': 'סגנון' }),
    tiles = () => /** @type {HTMLElement[]} */ ([...grid.children]),
    tabs = all.map(shelf =>
      el('button', { type: 'button', class: 'bgl-tab', 'data-shelf': shelf.id, onclick: () => open(shelf) }, shelf.name)
    )
  /** @param {Shelf} shelf */
  function open(shelf) {
    tabs.forEach((t, i) => t.setAttribute('aria-pressed', String(all[i] === shelf)))
    grid.replaceChildren(
      ...shelf.styles.map(([style, name]) =>
        el(
          'button',
          { type: 'button', class: 'bgl-tile', role: 'radio', 'data-style': style, onclick: () => pick(style) },
          thumbnail(style),
          el('span', { class: 'bgl-name' }, name)
        )
      )
    )
    grid.scrollTop = 0
    mark()
  }
  // רק ריבוע אחד בסדר של Tab: הנבחר, או הראשון
  function mark() {
    const chosen = tiles().find(t => t.dataset.style === value)
    for (const t of tiles()) {
      t.setAttribute('aria-checked', String(t === chosen))
      t.tabIndex = t === (chosen || tiles()[0]) ? 0 : -1
    }
    return chosen
  }
  /** @param {string} style */
  function pick(style) {
    value = style
    mark()
    on(style)
  }
  grid.addEventListener('keydown', e => {
    const rtl = getComputedStyle(grid).direction === 'rtl',
      columns = getComputedStyle(grid).gridTemplateColumns.split(' ').length,
      step = { ArrowDown: columns, ArrowUp: -columns, ArrowLeft: rtl ? 1 : -1, ArrowRight: rtl ? -1 : 1 }[e.key],
      next = step && tiles()[tiles().indexOf(/** @type {HTMLElement} */ (document.activeElement)) + step]
    if (!step) return
    e.preventDefault()
    if (!next) return
    pick(next.dataset.style || '')
    next.focus()
  })
  open(all.find(s => s.styles.some(([k]) => k === value)) || all[0])
  // החלון עוד לא על המסך: הגלילה אל הנבחר מחכה לו
  requestAnimationFrame(() => mark()?.scrollIntoView({ block: 'nearest' }))
  return el(
    'div',
    { class: 'bgl' },
    el('div', { class: 'bgl-tabs', role: 'group', 'aria-label': 'סוגי מסגרות' }, ...tabs),
    grid
  )
}
