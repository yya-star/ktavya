// @ts-check
// השורות של מפתח העניינים, אותו מבנה בכל המנועים, בעורך ובייצוא. מספרי העמודים מתמלאים אחרי העימוד (writeIndexPages).
import { stripNikud } from '../util.js'
import { uniq } from './indexdata.js'
import { ixClass } from './refnodes.js'

/** @typedef {import('./indexdata.js').IndexRef} IndexRef */

const make = (tag, className, text = '') => Object.assign(document.createElement(tag), { className, textContent: text })
/** האות שלפני קבוצת ערכים: עברית בלי ניקוד, לועזית גדולה, וכל השאר יחד @param {string} term */
export const letterOf = term => {
  const c = (/[\p{L}\p{N}]/u.exec(stripNikud(term)) || ['#'])[0]
  return /\d/.test(c) ? '0–9' : c.toUpperCase()
}

/** @param {any} a מאפייני הצומת @param {any[]} terms collectIndex @returns {HTMLElement} */
export function indexDOM(a, terms) {
  const box = make('div', ixClass(a)),
    list = make('div', 'ix-list')
  box.dataset.bid = a.id
  list.style.columnCount = String(a.cols || 2)
  let letter = ''
  for (const t of terms) {
    const row = make('div', 'ix-term')
    row.append(make('span', 'ix-name', t.term), numbers(a, t.refs, t.see))
    // האות והערך הראשון שלה הם יחידה אחת, כדי שלא ייפרדו בסוף טור
    const own = a.letters ? letterOf(t.term) : ''
    if (own !== letter) {
      const group = make('div', 'ix-group')
      group.append(make('div', 'ix-letter', own), row)
      list.append(group)
      letter = own
    } else list.append(row)
    for (const s of t.subs) {
      const parts = [make('span', 'ix-subname', s.sub), numbers(a, s.refs, s.see)]
      if (a.runin) row.append('; ', ...parts)
      else {
        const line = make('div', 'ix-sub')
        line.append(...parts)
        list.append(line)
      }
    }
  }
  if (!terms.length) list.append(make('div', 'ix-empty', 'אין עדיין ערכים מסומנים'))
  box.append(make('div', 'ix-title', a.title || 'מפתח עניינים'), list)
  return box
}

/** @param {any} a @param {IndexRef[]} refs @param {string | null} see */
function numbers(a, refs, see) {
  const s = make('span', 'ix-pages')
  if (see) s.textContent = ' ראה ' + see
  else if (a.by !== 'seif') {
    s.dataset.bids = refs.map(r => r.bid).join(' ')
    if (refs.some(r => r.look)) s.dataset.looks = refs.map(r => r.look || '-').join(' ')
    if (a.ranges) s.dataset.ranges = '1'
    s.textContent = ', 000'
  } else {
    const names = uniq(refs.map(r => r.seif).filter(Boolean))
    s.textContent = names.length ? ', ' + names.join(', ') : ''
  }
  return s
}

/** כותב את מספרי העמודים של ערך: לפי הסדר, בלי כפילויות, עמודים רצופים כטווח, ומספר מודגש או נטוי כמו שסומן
 * @param {HTMLElement} el @param {Map<string, number>} pageOf @param {(page: number) => string} label */
export function writeIndexPages(el, pageOf, label) {
  const { bids = '', looks = '', ranges } = el.dataset,
    marks = looks.split(' ')
  /** @type {Map<number, string>} */
  const pages = new Map()
  bids.split(' ').forEach((bid, i) => {
    const page = pageOf.get(bid),
      look = (marks[i] || '').replace('-', '')
    if (page != null) pages.set(page, look || pages.get(page) || '')
  })
  /** @type {{ from: number, to: number, look: string }[]} */
  const runs = []
  for (const [page, look] of [...pages].sort((a, b) => a[0] - b[0])) {
    const last = runs.at(-1)
    if (ranges && last && last.to === page - 1 && last.look === look) last.to = page
    else runs.push({ from: page, to: page, look })
  }
  el.replaceChildren()
  for (const { from, to, look } of runs) {
    const text = label(from) + (to > from ? '–' + label(to) : '')
    el.append(', ', look ? styled(text, look) : text)
  }
}
function styled(text, look) {
  const s = make('span', '', text)
  if (look.includes('b')) s.style.fontWeight = '700'
  if (look.includes('i')) s.style.fontStyle = 'italic'
  return s
}
