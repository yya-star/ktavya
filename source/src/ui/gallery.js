// @ts-check
// גלריה אחת לכל החלונות: כרטיסים עם תמונה ושם, מחולקים לקבוצות, וכפתורי סינון לקבוצה אחת. משמשת למסגרות, למפרידים,
// לדפי השער, לעיצוב הכותרות ולאותיות הפתיחה. המראה של כל אחת – לפי look בקובץ 57-gallery.css.
// מקלדת: Tab נכנס אל הכרטיס שנבחר, החצים עוברים בין הכרטיסים, Home ו־End לראשון ולאחרון, ו־Enter מאשר
import { el } from '../util.js'

/** @typedef {{ id: string, name: string, draw: () => Node | string }} Card */
/** @typedef {{ id: string, name: string, cards: Card[] }} Shelf */
/** קבוצה אחת בלי כותרת ובלי סינון @param {Card[]} cards @returns {Shelf[]} */
export const flat = cards => [{ id: '', name: '', cards }]

/**
 * @param {object} how
 * @param {Shelf[]} how.shelves
 * @param {string} how.label שם הגלריה לקוראי מסך
 * @param {string} how.look
 * @param {(id: string) => void} how.onPick
 * @param {() => void} [how.onAccept] לחיצה כפולה או Enter
 * @param {string | null} [how.value]
 * @param {boolean} [how.browse] החצים רק עוברים, ובוחרים ב־Enter או בלחיצה: כשהבחירה סוגרת את הגלריה
 * @param {boolean} [how.lazy] הציור של כרטיס נבנה רק כשהוא נגלל אל המסך
 * @param {string} [how.only] הקבוצה שמוצגת בפתיחה
 * @param {Partial<CSSStyleDeclaration>} [how.space] המקום של ציור שעוד לא נבנה
 */
export function gallery({ shelves, label, look, onPick, onAccept, value = null, browse, lazy, only = '', space }) {
  const list = el('div', { class: 'gal-list', role: 'radiogroup', 'aria-label': label }),
    filters = el('div', { class: 'gal-filters', role: 'group', 'aria-label': 'סינון לפי קבוצה' }),
    root = el('div', { class: 'gal gal-' + look }, filters, list)
  /** @type {Map<HTMLElement, Card>} */
  let cards = new Map()
  const seen = lazy
    ? new IntersectionObserver(
        entries => {
          for (const { target, isIntersecting } of entries)
            if (isIntersecting) paint(/** @type {HTMLElement} */ (target))
        },
        { root: list, rootMargin: '300px' }
      )
    : null
  const paint = card => {
    seen?.unobserve(card)
    card.querySelector('.gal-art').replaceChildren(cards.get(card)?.draw() ?? '')
  }
  const drawAll = () => {
    seen?.disconnect()
    for (const card of cards.keys()) seen ? seen.observe(card) : paint(card)
  }
  /** @param {Card} item */
  function cardOf(item) {
    const card = el(
      'button',
      {
        ...{ type: 'button', class: 'gal-card', role: 'radio', 'data-id': item.id },
        ...{ title: item.name, 'aria-label': item.name },
        ...{ onclick: () => pick(item.id), ...(onAccept ? { ondblclick: onAccept } : {}) }
      },
      el('span', { class: 'gal-art', 'aria-hidden': 'true', ...(space ? { style: space } : {}) }),
      el('span', { class: 'gal-name', 'aria-hidden': 'true' }, item.name)
    )
    cards.set(card, item)
    return card
  }
  const shown = () => [...cards.keys()].filter(c => !c.closest('section')?.hidden)

  /** מסמן את הכרטיס הנבחר; רק הוא, או הראשון, בסדר של Tab @param {string | null} id */
  function mark(id) {
    value = id
    const all = shown(),
      stop = all.find(c => c.dataset.id === id) || all[0]
    for (const c of cards.keys()) {
      c.setAttribute('aria-checked', String(c.dataset.id === id))
      c.tabIndex = c === stop ? 0 : -1
    }
  }
  /** @param {string} id */
  function pick(id) {
    mark(id)
    onPick(id)
  }
  /** @param {string} group ריק – הכול */
  function filter(group) {
    only = group
    for (const s of list.children) /** @type {HTMLElement} */ (s).hidden = !!only && s.dataset.group !== only
    for (const b of filters.children) b.setAttribute('aria-pressed', String(b.dataset.group === only))
    list.scrollTop = 0
    mark(value)
  }
  /** @param {Shelf[]} next */
  function fill(next) {
    const full = next.filter(s => s.cards.length),
      single = full.length < 2
    cards = new Map()
    list.replaceChildren(
      ...full.map(s =>
        el(
          'section',
          { class: 'gal-group', 'data-group': s.id, ...(s.name ? { role: 'group', 'aria-label': s.name } : {}) },
          single ? null : el('h3', { 'aria-hidden': 'true' }, s.name),
          el('div', { class: 'gal-cards' }, ...s.cards.map(cardOf))
        )
      )
    )
    filters.hidden = single
    filters.replaceChildren(
      ...(single ? [] : [{ id: '', name: 'הכול' }, ...full]).map(({ id, name }) =>
        el('button', { type: 'button', class: 'gal-filter', 'data-group': id, onclick: () => filter(id) }, name)
      )
    )
    drawAll()
    filter(full.some(s => s.id === only) ? only : '')
  }
  /** הכרטיס הקרוב ביותר בשורה שמעל או מתחת @param {HTMLElement} from @param {1 | -1} down */
  function beside(from, down) {
    const at = from.getBoundingClientRect(),
      far = c => {
        const r = c.getBoundingClientRect()
        return Math.abs(r.top - at.top) * 100 + Math.abs(r.left - at.left)
      }
    return shown()
      .filter(c => down * (c.getBoundingClientRect().top - at.top) > 4)
      .sort((a, b) => far(a) - far(b))[0]
  }
  list.addEventListener('keydown', e => {
    const all = shown(),
      now = all.find(c => c === e.target)
    if (!now || e.ctrlKey || e.altKey || e.metaKey) return
    if (e.key === 'Enter' && onAccept) {
      e.preventDefault()
      if (now.dataset.id !== value) pick(now.dataset.id || '')
      return onAccept()
    }
    const at = all.indexOf(now),
      forward = getComputedStyle(list).direction === 'rtl' ? 1 : -1,
      to = {
        ArrowLeft: () => all[at + forward],
        ArrowRight: () => all[at - forward],
        ArrowDown: () => beside(now, 1),
        ArrowUp: () => beside(now, -1),
        Home: () => all[0],
        End: () => all.at(-1)
      }[e.key]
    if (!to) return
    e.preventDefault()
    const next = to()
    if (!next) return
    if (!browse) pick(next.dataset.id || '')
    next.focus()
    next.scrollIntoView({ block: 'nearest' })
  })
  fill(shelves)
  return {
    ...{ el: root, list, filters, fill, mark },
    /** מה שמצויר השתנה (הצבע, למשל) */
    refresh: drawAll,
    /** גלילה אל הבחירה, כשהגלריה כבר על המסך. רק הרשימה נגללת, ולא החלון שמסביבה */
    reveal: () => {
      const card = list.querySelector('[aria-checked="true"]')
      if (!card) return
      const at = card.getBoundingClientRect(),
        view = list.getBoundingClientRect()
      if (at.top < view.top || at.bottom > view.bottom)
        list.scrollTop += (at.top + at.bottom - view.top - view.bottom) / 2
    },
    close: () => seen?.disconnect()
  }
}
