// @ts-check
// הכרטיסים של הגלריה: קבוצה לכל סוג דף, ובכל כרטיס עמוד מוקטן שמצויר כשהוא נגלל אל המסך
import { TEMPLATE_GROUPS } from '../../doc/titletemplates.js'
import { el } from '../../util.js'
import { miniature, miniatureSize } from './miniature.js'

const WIDTH = 118

/** @typedef {import('../../doc/titletemplates.js').TitleTemplate} Template */
/** @param {{ pageOf: (t: Template) => Parameters<typeof miniature>[0], onPick: (t: Template) => void, onUse: () => void }} on
 * pageOf – מה מצויר בכרטיס; onUse – לחיצה כפולה */
export function templateCards({ pageOf, onPick, onUse }) {
  const list = el('div', { class: 'tg-list', role: 'group', 'aria-label': 'עיצובים' }),
    nav = el('nav', { class: 'tg-nav', 'aria-label': 'סוג הדף' })
  /** @type {Map<HTMLElement, Template>} */
  let cards = new Map()
  const seen = new IntersectionObserver(
    entries => {
      for (const { target, isIntersecting } of entries) if (isIntersecting) paint(/** @type {HTMLElement} */ (target))
    },
    { root: list, rootMargin: '300px' }
  )
  const paint = card => {
    const tpl = cards.get(card)
    seen.unobserve(card)
    if (tpl) card.querySelector('.tg-mini')?.replaceWith(miniature(pageOf(tpl), WIDTH).el)
  }
  const cardOf = tpl => {
    const card = el(
      'button',
      {
        ...{ type: 'button', class: 'tg-card', tabindex: '-1', 'data-tpl': tpl.id, 'aria-pressed': 'false' },
        ...{ onclick: () => onPick(tpl), ondblclick: onUse }
      },
      el('span', { class: 'tg-mini', style: miniatureSize(WIDTH) }),
      el('span', { class: 'tg-name' }, tpl.name)
    )
    cards.set(card, tpl)
    return card
  }
  // החצים עוברים בין הכרטיסים, ו־Tab יוצא מהם
  list.addEventListener('keydown', e => {
    const all = [...cards.keys()],
      at = all.indexOf(/** @type {HTMLElement} */ (document.activeElement)),
      here = all[at]
    if (!here) return
    const column = step => {
      const { left, top } = here.getBoundingClientRect(),
        rows = all.filter(c => (c.getBoundingClientRect().top - top) * step > 4),
        next = (step > 0 ? rows : rows.reverse())[0]?.getBoundingClientRect().top
      return rows
        .filter(c => Math.abs(c.getBoundingClientRect().top - next) < 4)
        .sort(
          (a, b) => Math.abs(a.getBoundingClientRect().left - left) - Math.abs(b.getBoundingClientRect().left - left)
        )[0]
    }
    const to = {
      ArrowLeft: () => all[at + 1],
      ArrowRight: () => all[at - 1],
      ArrowDown: () => column(1),
      ArrowUp: () => column(-1)
    }[e.key]
    if (!to) return
    e.preventDefault()
    const next = to()
    next?.focus()
    next?.click()
  })
  return {
    ...{ list, nav },
    /** @param {Template[]} templates */
    fill(templates) {
      seen.disconnect()
      cards = new Map()
      const groups = TEMPLATE_GROUPS.map(([id, name]) => ({ id, name, own: templates.filter(t => t.group === id) }))
        .filter(g => g.own.length)
        .map(g => ({
          ...g,
          box: el(
            'section',
            { class: 'tg-group', 'data-group': g.id },
            el('h3', {}, g.name),
            el('div', { class: 'tg-cards' }, ...g.own.map(cardOf))
          )
        }))
      list.replaceChildren(...groups.map(g => g.box))
      nav.replaceChildren(
        ...groups.map(g =>
          el(
            'button',
            { type: 'button', onclick: () => list.scrollTo({ top: g.box.offsetTop - list.offsetTop }) },
            g.name
          )
        )
      )
      for (const card of cards.keys()) seen.observe(card)
    },
    /** הצבע השתנה: מציירים שוב, כל כרטיס כשהוא נראה */
    refresh() {
      seen.disconnect()
      for (const card of cards.keys()) seen.observe(card)
    },
    /** @param {string | null} id */
    mark(id) {
      const all = [...cards],
        chosen = all.find(([, t]) => t.id === id)?.[0]
      for (const [card] of all) {
        card.setAttribute('aria-pressed', String(card === chosen))
        card.tabIndex = card === (chosen || all[0][0]) ? 0 : -1
      }
      return chosen || null
    },
    close: () => seen.disconnect()
  }
}
