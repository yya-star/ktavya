import { el } from '../../../util.js'
import { linkGrid } from '../controls.js'

export const SECTION_PLACES = {
  bottom: 'תחתית העמוד',
  inner: 'צד פנימי',
  outer: 'צד חיצוני',
  right: 'צד ימין',
  left: 'צד שמאל',
  margin: 'כותרות צד בשוליים',
  end: 'סוף החיבור',
  inline: 'בתוך הטקסט בסוגריים',
  hidden: 'מוסתר'
}

const GROUPS = [
  ['', ['position', 'columns', 'runIn', 'showTitle', 'lead']],
  [
    'המקום והצורה של הפירוש הזה',
    ['sideW', 'sideGap', 'crown', 'titleAt', 'titleSize', 'sideLine', 'soloWrap', 'catchword'].concat([
      'marginSide',
      'marginFlow',
      'sep'
    ])
  ],
  ['גופן, גודל וריווח', ['font', 'fontSize', 'lh', 'wordSpace', 'track', 'align', 'leadSize', 'leadFont']],
  ['הגדרות מדור מתקדמות', ['widthFrac', 'sideBySide', 'indent2', 'lastCenter', 'labelBold', 'contMark']]
]

// The same controls and callbacks are used in the expanded groups and old grid.
export function sectionFields(grid, organized) {
  if (!organized) return linkGrid(grid)
  const nodes = [...grid.children]
  const used = new Set()
  const groups = GROUPS.flatMap(([title, ids]) => {
    const rows = ids.flatMap(id => {
      const matches = nodes.filter(n => n.dataset.noteField === id)
      matches.forEach(n => used.add(n))
      return matches
    })
    const form = linkGrid(el('div', { class: 'sec-grid sec-field-grid' }, ...rows))
    if (!rows.length) return []
    return [title ? el('details', { class: 'sec-extra' }, el('summary', {}, title), form) : form]
  })
  const rest = nodes.filter(n => !used.has(n))
  if (rest.length) groups.push(linkGrid(el('div', { class: 'sec-grid sec-field-grid' }, ...rest)))
  return el('div', { class: 'sec-field-groups' }, ...groups)
}

const selected = new WeakMap()
let serial = 0
export function sectionAccordion(meta, list = meta.layout.sections) {
  const name = 'ky-section-' + ++serial
  const preferred = selected.get(meta)
  const initial =
    list.find(s => s.id === preferred) || list.find(s => s.systems.length && s.position !== 'hidden') || list[0]
  return {
    select(id) {
      selected.set(meta, id)
    },
    card(s, content, locked) {
      const title = el('strong', { class: 'sec-summary-name' })
      const status = el('small', { class: 'sec-summary-status' })
      const summary = el(
        'summary',
        {},
        locked ? null : el('span', { class: 'sc-drag', title: 'גרירה לשינוי הסדר' }, '⠿'),
        el('span', { class: 'sec-summary-text' }, title, status)
      )
      const refresh = () => {
        title.textContent = s.title || 'מדור'
        const names = meta.systems
          .filter(x => s.systems.includes(x.id))
          .map(x => x.name)
          .join(', ')
        status.textContent = [SECTION_PLACES[s.position] || s.position, names || 'ללא סוגי הערות']
          .filter(Boolean)
          .join(' · ')
      }
      const details = el(
        'details',
        { class: 'sec-card sec-accordion-card', name, 'data-section-card': s.id, open: s === initial || null },
        summary,
        el('div', { class: 'sec-card-body' }, ...content)
      )
      details.addEventListener('toggle', () => {
        if (details.open && details.isConnected) selected.set(meta, s.id)
      })
      refresh()
      return { details, refresh }
    }
  }
}
