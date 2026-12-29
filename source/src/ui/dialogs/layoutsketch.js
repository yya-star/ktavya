// ציור סכמטי של שני עמודים זה מול זה לפי פריסה (layout) – ליוצר התבניות. לא מעמד טקסט: רק אזורים.
// בספר עברי העמוד האי־זוגי משמאל, והשדרה שלו מימין (layout/engine/measure.js: spineRight = odd).
import { el } from '../../util.js'

import { groupsOf } from '../../doc/notegroups.js'

const SIDES = new Set(['inner', 'outer', 'right', 'left'])
// באיזה צד של העמוד המדור, לפי זוגיות העמוד
function sideOf(pos, odd) {
  if (pos === 'right' || pos === 'left') return pos
  if (pos === 'inner') return odd ? 'right' : 'left'
  return odd ? 'left' : 'right'
}
const lines = (n, rule) =>
  el('div', { class: 'ls-lines' + (rule ? ' rule' : '') }, ...Array.from({ length: Math.max(1, n) }, () => el('span')))

function zone(cls, title, cols, rule, color) {
  const z = el('div', { class: 'ls-zone ' + cls }, el('b', {}, title), lines(cols, rule))
  if (color) z.style.setProperty('--ls-c', color)
  return z
}

/**
 * @param {object} L פריסה
 * @param {(sec: object) => string} nameOf שם להצגה למדור
 * @param {(sec: object) => string} [colorOf] צבע המערכת
 */
export function layoutSketch(L, nameOf, colorOf = () => '') {
  const P = L.page
  const visible = L.sections.filter(s => s.systems?.length || s.roles?.length)
  const sides = visible.filter(s => SIDES.has(s.position))
  const bottoms = visible.filter(s => s.position === 'bottom')
  const margins = visible.filter(s => s.position === 'margin')
  const ends = visible.filter(s => s.position === 'end')
  const hidden = visible.filter(s => s.position === 'hidden')
  const groups = groupsOf(L)
  const pageW = 150
  const page = odd => {
    const sheet = el('div', { class: 'ls-sheet' })
    sheet.style.aspectRatio = P.w + ' / ' + P.h
    const pct = v => (v / P.w) * 100 + '%'
    const inner = pct(P.inner),
      outer = pct(P.mirror === false ? P.inner : P.outer)
    // השדרה מימין בעמוד האי־זוגי
    sheet.style.paddingRight = odd ? inner : outer
    sheet.style.paddingLeft = odd ? outer : inner
    sheet.style.paddingTop = (P.top / P.h) * 100 * (P.h / P.w) + '%'
    sheet.style.paddingBottom = (P.bottom / P.h) * 100 * (P.h / P.w) + '%'
    if (P.header !== false) sheet.append(el('div', { class: 'ls-head' }, 'כותרת'))
    const top = el('div', { class: 'ls-top' })
    const body = zone('ls-body', 'גוף', L.body?.columns || 1, false)
    const right = sides.filter(s => sideOf(s.position, odd) === 'right')
    const left = sides.filter(s => sideOf(s.position, odd) === 'left')
    const sideZone = s => {
      const z = zone('ls-side', nameOf(s), 1, false, colorOf(s))
      z.style.flex = '0 0 ' + Math.round((s.sideW || L.body?.sideWidth || 0.26) * 100) + '%'
      return z
    }
    // הסדר בשורה: ימין ← שמאל (הקופסה בכיוון ltr, ולכן מוסיפים משמאל לימין)
    top.append(...left.map(sideZone), body, ...right.map(sideZone))
    sheet.append(top)
    for (const [s, other] of groups || bottoms.map(s => [s])) {
      if (!other) sheet.append(zone('ls-bottom', nameOf(s), s.columns || 1, s.colRule, colorOf(s)))
      else
        sheet.append(
          el('div', { class: 'ls-pair' }, ...[s, other].map(x => zone('ls-bottom', nameOf(x), 1, false, colorOf(x))))
        )
    }
    if (P.pageNum && P.pageNum !== 'none') {
      const pos = String(P.pageNum)
      const n = el('div', { class: 'ls-num' }, odd ? 'א' : 'ב')
      n.style.textAlign = pos.includes('outer')
        ? odd
          ? 'left'
          : 'right'
        : pos.includes('inner')
          ? odd
            ? 'right'
            : 'left'
          : 'center'
      if (pos.startsWith('top')) sheet.prepend(n)
      else sheet.append(n)
    }
    if (margins.length) {
      // מדור שנקבע לו שול עומד שם, והשאר בשול החיצוני
      for (const where of ['right', 'left']) {
        const here = margins.filter(s => sideOf(s.marginSide || 'outer', odd) === where)
        if (!here.length) continue
        const m = el('div', { class: 'ls-margin' }, el('i'))
        m.style[where] = '1.5%'
        m.title = here.map(nameOf).join(', ')
        sheet.append(m)
      }
    }
    return el(
      'div',
      { class: 'ls-page', style: { width: pageW + 'px' } },
      el('div', { class: 'ls-cap' }, odd ? 'עמוד אי־זוגי' : 'עמוד זוגי'),
      sheet
    )
  }
  const notes = []
  if (margins.length) notes.push('בשוליים: ' + margins.map(nameOf).join(', '))
  if (ends.length) notes.push('בסוף החיבור: ' + ends.map(nameOf).join(', '))
  if (hidden.length) notes.push('לא מודפס: ' + hidden.map(nameOf).join(', '))
  return el(
    'div',
    { class: 'ls' },
    el('div', { class: 'ls-spread' }, page(true), page(false)),
    notes.length ? el('div', { class: 'ls-notes' }, ...notes.map(t => el('div', {}, t))) : null,
    el('div', { class: 'ls-hint' }, 'המחשה של מקום כל חלק בעמוד. הגבהים בפועל נקבעים לפי הטקסט.')
  )
}
