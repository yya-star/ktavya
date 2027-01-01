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

// אותן קבוצות ואותו סדר בכרטיס של כל מפרש ובכרטיס של הטקסט (../layoutmaker/textcard.js)
const NAMES = {
  letters: 'אותיות',
  lines: 'שורות ופסקאות',
  opening: 'פתיחה ושם',
  marks: 'סימון',
  place: 'טורים ומקום',
  more: 'הגדרות מדור מתקדמות'
}
const GROUPS = [
  ['', ['position', 'runIn']],
  ['letters', ['font', 'fontSize', 'wordSpace', 'track', 'color', 'bold', 'points']],
  ['lines', ['lh', 'align', 'firstIndent', 'indent2', 'lastCenter', 'noteGap', 'startLines', 'joinSame']],
  [
    'opening',
    ['lead', 'leadTo', 'leadSize', 'leadFont', 'showTitle', 'titleFont', 'titleSize', 'titleAlign', 'titleAt']
  ],
  ['marks', ['markFmt', 'raise', 'markBold']],
  [
    'place',
    [
      'columns',
      'colGap',
      'noteGapSync',
      'colRule',
      'sideW',
      'sideGap',
      'crown',
      'sideLine',
      'soloWrap',
      'catchword',
      'marginSide',
      'marginFlow',
      'sep'
    ]
  ],
  ['more', ['widthFrac', 'sideBySide', 'labelBold', 'contMark']]
]
/** מה מעתיקים כשמחילים קבוצה על כל המפרשים */
export const SHARED = {
  letters: ['font', 'fontSize', 'wordSpace', 'track', 'color', 'bold', 'points'],
  lines: ['lh', 'align', 'firstIndent', 'indent2', 'lastCenter', 'noteGap', 'startLines', 'joinSame'],
  opening: ['lead', 'leadN', 'leadTo', 'leadSize', 'leadFont', 'titleFont', 'titleSize', 'titleAlign']
}
/** מחיל קבוצת הגדרות של מדור על שאר המדורים שמודפסים. כותרות צד בשוליים נשארות כמו שהן
 * @param {any} L @param {any} from @param {string} group */
export function shareGroup(L, from, group) {
  for (const s of L.sections) {
    if (s === from || !s.systems?.length || s.position === 'hidden' || s.position === 'margin') continue
    for (const k of SHARED[group])
      if (from[k] === undefined) delete s[k]
      else s[k] = from[k]
  }
}

/** קבוצה אחת בכרטיס @param {string} id @param {HTMLElement} content @param {boolean} [open] @param {HTMLElement | null} [tool] */
export const cardGroup = (id, content, open = false, tool = null) =>
  el(
    'details',
    { class: 'sec-extra', 'data-group-of': id, open: open || null },
    el('summary', {}, NAMES[id]),
    content,
    tool
  )

// The same controls and callbacks are used in the expanded groups and old grid.
/** @param {HTMLElement} grid @param {boolean} organized @param {(group: string) => void} [share] */
export function sectionFields(grid, organized, share) {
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
    if (!title) return [form]
    const tool =
      share && SHARED[title]
        ? el(
            'button',
            {
              type: 'button',
              class: 'btn sm sec-share',
              title: 'ההגדרות שבקבוצה הזאת יועתקו לכל המפרשים',
              onclick: () => share(title)
            },
            'להחיל על כל המפרשים'
          )
        : null
    return [cardGroup(title, form, false, tool)]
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
