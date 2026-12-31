// @ts-check
// הגלריה של המפרידים: הצורות הוותיקות והעיטורים מהספרייה, בקבוצות, כל אחד מצויר כמו שהוא נראה בחיבור.
// מקלדת: החצים עוברים בין הכרטיסים ובוחרים, Home ו־End לראשון ולאחרון, Enter מאשר
import { DOMSerializer } from 'prosemirror-model'
import { DIVIDER_LOOKS } from '../doc/dividers.js'
import { schema } from '../doc/schema.js'
import { dividerArt } from '../ornaments/dividerart.js'
import { ornamentsOf } from '../ornaments/registry.js'
import { el } from '../util.js'

/** הגובה במ״מ קובע אם מפריד דק, בינוני או עשיר */
const heightOf = rec => ((rec.size || 60) * rec.box[1]) / rec.box[0]
const weigh = (min, max) => () =>
  ornamentsOf('divider')
    .filter(r => r.kind !== 'frame' && heightOf(r) >= min && heightOf(r) < max)
    .map(r => [r.id, r.name])
const kind = k => () => ornamentsOf(k).map(r => [r.id, r.name])
/** @type {[string, string, () => string[][]][]} */
const GROUPS = [
  ['classic', 'פשוטים', () => DIVIDER_LOOKS.map(([k, name]) => [k, name])],
  ['thin', 'דקים', weigh(0, 6)],
  ['medium', 'בינוניים', weigh(6, 13)],
  ['rich', 'עשירים', weigh(13, Infinity)],
  ['tail', 'עיטורי סיום', kind('tailpiece')],
  ['head', 'עיטורי ראש', kind('headpiece')],
  ['medallion', 'מדליונים', kind('medallion')]
]

/** המפריד כמו שהוא בחיבור @param {Record<string, any>} attrs @returns {Node} */
export const drawDivider = attrs =>
  DOMSerializer.fromSchema(schema).serializeNode(schema.nodes.divider.create({ id: 'preview', ...attrs }))

/** @param {{ value: string, onPick: (kind: string) => void, onAccept: () => void }} how */
export function dividerGallery({ value, onPick, onAccept }) {
  /** @type {HTMLButtonElement[]} */
  const cards = []
  let chosen = value
  const card = ([k, name]) => {
    // המדליון מצויר עם אות, כי זה מה שהוא נועד לו
    const sample = drawDivider({ kind: k, caption: dividerArt(k)?.kind === 'medallion' ? 'א' : '' }),
      b = /** @type {HTMLButtonElement} */ (
        el(
          'button',
          {
            ...{ type: 'button', class: 'dvg-card', role: 'radio', 'data-k': k, title: name },
            onclick: () => pick(k),
            ondblclick: () => (pick(k), onAccept())
          },
          el('span', { class: 'dvg-art ky-doc', 'aria-hidden': 'true', dir: 'rtl' }, sample),
          el('span', { class: 'dvg-name' }, name)
        )
      )
    cards.push(b)
    return b
  }
  const sections = GROUPS.map(([id, name, list]) =>
      el(
        'section',
        { class: 'dvg-group', 'data-group': id, role: 'group', 'aria-label': name },
        el('h3', {}, name),
        el('div', { class: 'dvg-cards' }, ...list().map(card))
      )
    ),
    grid = el('div', { class: 'dvg-list', role: 'radiogroup', 'aria-label': 'צורת המפריד' }, ...sections),
    shown = () => cards.filter(b => !b.closest('section')?.hidden)

  function mark() {
    const seen = shown(),
      stop = seen.find(b => b.dataset.k === chosen) || seen[0]
    for (const b of cards) {
      b.setAttribute('aria-checked', String(b.dataset.k === chosen))
      b.tabIndex = b === stop ? 0 : -1
    }
  }
  function pick(k) {
    chosen = k
    mark()
    onPick(k)
  }
  const filters = [['', 'הכול'], ...GROUPS].map(([id, name]) =>
    el('button', { type: 'button', class: 'dvg-filter', 'data-filter': id, onclick: () => filter(id) }, name)
  )
  function filter(id) {
    for (const s of sections) s.hidden = !!id && s.dataset.group !== id
    for (const b of filters) b.setAttribute('aria-pressed', String(b.dataset.filter === id))
    grid.scrollTop = 0
    mark()
  }
  /** הכרטיס הקרוב ביותר בשורה שמעל או מתחת */
  function beside(from, down) {
    const at = from.getBoundingClientRect(),
      far = b => {
        const r = b.getBoundingClientRect()
        return Math.abs(r.top - at.top) * 100 + Math.abs(r.left - at.left)
      }
    return shown()
      .filter(b => (down ? 1 : -1) * (b.getBoundingClientRect().top - at.top) > 4)
      .reduce((a, b) => (!a || far(b) < far(a) ? b : a), /** @type {HTMLButtonElement | null} */ (null))
  }
  grid.addEventListener('keydown', e => {
    const now = /** @type {HTMLElement} */ (e.target).closest('.dvg-card'),
      list = shown(),
      i = list.findIndex(b => b === now)
    if (!now || i < 0 || e.ctrlKey || e.altKey || e.metaKey) return
    if (e.key === 'Enter') {
      e.preventDefault()
      return onAccept()
    }
    const to = {
      ArrowLeft: () => list[i + 1],
      ArrowRight: () => list[i - 1],
      ArrowDown: () => beside(now, true),
      ArrowUp: () => beside(now, false),
      Home: () => list[0],
      End: () => list[list.length - 1]
    }[e.key]
    if (!to) return
    e.preventDefault()
    const next = to()
    if (!next) return
    pick(next.dataset.k || '')
    next.focus()
    next.scrollIntoView({ block: 'nearest' })
  })
  filter('')
  return {
    el: el(
      'div',
      { class: 'dvg' },
      el('div', { class: 'dvg-filters', role: 'group', 'aria-label': 'קבוצות המפרידים' }, ...filters),
      grid
    ),
    /** גלילה אל הצורה שנבחרה, כשהחלון כבר על המסך */
    reveal: () => cards.find(b => b.dataset.k === chosen)?.scrollIntoView({ block: 'center' })
  }
}
