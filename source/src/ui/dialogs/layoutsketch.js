// ציור סכמטי של שני עמודים זה מול זה לפי פריסה (layout) – להגדרות העימוד וליוצר התבניות. לא מעמד טקסט: רק אזורים,
// באותו סגנון של כרטיסי צורות הדף (ui/shell/pageshapes.js).
// בספר עברי העמוד האי־זוגי משמאל, והשדרה שלו מימין (layout/engine/measure.js: spineRight = odd).
import { el } from '../../util.js'

import { groupsOf } from '../../doc/notegroups.js'
import { label, named } from '../shell/pageshapes.js'

const SIDES = new Set(['inner', 'outer', 'right', 'left'])
// המידות באחוזים משטח הטקסט
const GAP = 2.5,
  COL_GAP = 4,
  ROW = 11, // מדור לבדו בתחתית
  PAIR = 34, // זוג, עם ההמשך של הארוך
  MORE = 10, // ההמשך של הארוך לרוחב העמוד
  OPEN = 15, // שורות הפתיחה של הפירושים
  LEAST_BODY = 24
const box = (x0, y0, x1, y1) => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1]
]
// באיזה צד של העמוד המדור, לפי זוגיות העמוד
function sideOf(pos, odd) {
  if (pos === 'right' || pos === 'left') return pos
  if (pos === 'inner') return odd ? 'right' : 'left'
  return odd ? 'left' : 'right'
}
const colsOf = s => Math.max(1, Math.min(3, +s.columns || 1))

/** מה שעומד בתחתית, מלמעלה למטה, כמו שהעימוד מציב (layout/lines/content.js): מדור לבדו או שניים זה לצד זה.
 * במשנה ברורה שני הביאורים הראשונים תמיד זוג, גם כשהסידור לא נשמר בחיבור, והשאר מתחתם לרוחב העמוד.
 * @returns {{ list: any[], cols: number }[]} */
function bottomRows(L, bottoms) {
  const groups = groupsOf(L)
  if (groups) return groups.map(list => ({ list, cols: colsOf(list[0]) }))
  if (L.body?.laneBySection) return bottoms.map(s => ({ list: [s], cols: colsOf(s) }))
  const two = L.template === 'mb' ? bottoms.filter(s => s.id === 'x1' || s.id === 'x2') : [],
    rest = bottoms.filter(s => !two.includes(s)),
    cols = L.template === 'mb' ? 1 : Math.min(...rest.map(colsOf))
  two.sort((a, b) => (a.id < b.id ? -1 : 1))
  return [...(two.length ? [{ list: two, cols: 1 }] : []), ...rest.map(s => ({ list: [s], cols }))]
}

// זוג זה לצד זה. איזה מהם ארוך תלוי בטקסט; בציור השני ארוך, וממשיך מתחת לראשון לרוחב העמוד (layout/lines/pair.js)
function pairParts(L, [first, second], y0, y1) {
  const at = (100 - COL_GAP) * (1 - (L.body?.pairRatio || 0.5)),
    x = at + COL_GAP
  if (L.body?.expand === false || !first.systems?.length || !second.systems?.length)
    return [
      { s: first, at: box(x, y0, 100, y1) },
      { s: second, at: box(0, y0, at, y1) }
    ]
  const turn = y1 - ((y1 - y0) * MORE) / PAIR,
    end = turn - GAP
  return [
    { s: first, at: box(x, y0, 100, end) },
    {
      s: second,
      at: [
        [0, y0],
        [at, y0],
        [at, turn],
        [100, turn],
        [100, y1],
        [0, y1]
      ],
      name: box(0, y0, at, end)
    }
  ]
}

const flip = at => at.map(([x, y]) => [100 - x, y]).reverse()

// הגוף והפירושים שבצדיו, בין y0 ל־y1
function topParts(L, right, left, y0, y1) {
  const cols = colsOf(L.body || {}),
    body = { role: 'body' }
  if (!right.length && !left.length) return [{ ...body, at: box(0, y0, 100, y1), cols }]
  const widthOf = list => (list.length ? (list[0].sideW || L.body?.sideWidth || 0.26) * 100 : 0),
    [r, l] = [right, left].map(widthOf),
    both = !!r && !!l,
    lines = L.template === 'gemara' ? (L.body?.crownLines ?? 4) : 0,
    crown = [right, left].map(list => both && (list[0].crown ?? lines) > 0),
    from = crown.some(Boolean) ? y0 + OPEN : y0,
    bodyTop = from === y0 ? y0 : from + GAP,
    half = (100 - GAP) / 2
  const [alone, other] = [...right, ...left]
  // פירוש יחיד שעומד משני הצדדים: שורות הפתיחה לכל רוחב העמוד, והגוף ביניהם (layout/lines/sidecols.js)
  if (alone?.soloWrap && !other && (alone.crown ?? lines) > 0) {
    const w = r || l,
      top = y0 + OPEN
    return [
      {
        s: alone,
        at: [
          [0, y0],
          [100, y0],
          [100, y1],
          [100 - w, y1],
          [100 - w, top],
          [w, top],
          [w, y1],
          [0, y1]
        ],
        name: box(0, y0, 100, top)
      },
      { ...body, at: box(w + GAP, top + GAP, 100 - w - GAP, y1) }
    ]
  }
  // כמה מדורים באותו צד עומדים זה מתחת לזה. הפירוש פותח בשורות רחבות מעל הגוף, וממשיך בטור צר
  const side = (list, w, open, y2) =>
    list.map((s, i) => {
      const step = (y2 - y0 + GAP) / list.length,
        a = y0 + i * step,
        b = a + step - GAP
      if (i || !open) return { s, at: box(100 - w, !i && from > y0 ? from : a, 100, b) }
      const x = 100 - half
      return {
        s,
        at: [
          [x, a],
          [100, a],
          [100, b],
          [100 - w, b],
          [100 - w, from],
          [x, from]
        ],
        name: box(x, a, 100, from)
      }
    })
  // בלי שורות פתיחה: במקום שהפירוש השמאלי או הימני נגמר, הטקסט מתרחב
  const low = both && from === y0 ? y1 - (y1 - y0) * 0.28 : y1,
    turn = low + GAP,
    x0 = l ? l + GAP : 0,
    x1 = r ? 100 - r - GAP : 100
  return [
    ...side(right, r, crown[0], y1),
    ...side(left, l, crown[1], low).map(p => ({ ...p, at: flip(p.at), name: p.name && flip(p.name) })),
    low < y1
      ? {
          ...body,
          at: [
            [x0, y0],
            [x1, y0],
            [x1, y1],
            [0, y1],
            [0, turn],
            [x0, turn]
          ],
          name: box(x0, y0, x1, low)
        }
      : { ...body, at: box(x0, bodyTop, x1, y1) }
  ]
}

const visibleIn = L => L.sections.filter(s => s.systems?.length || s.roles?.length)

/** האזורים של עמוד אחד מלמעלה למטה, באחוזים משטח הטקסט: הגוף והצדדים, ומתחתיהם המדורים. כשיש מדורים רבים הם נמוכים
 * יותר, כדי שיישאר מקום לגוף
 * @param {any} L פריסה @param {boolean} odd @returns {{ s?: any, role?: string, at: number[][], name?: number[][], cols?: number }[]} */
export function pageParts(L, odd) {
  const visible = visibleIn(L),
    bottoms = visible.filter(s => s.position === 'bottom'),
    // בטקסט מקביל ההערה הראשונה עומדת מול הגוף
    facing = L.template === 'parallel' ? bottoms.find(s => s.id === 'x1') : null,
    rows = bottomRows(
      L,
      bottoms.filter(s => s !== facing)
    ),
    heights = rows.map(r => (r.list.length > 1 ? PAIR : ROW)),
    need = heights.reduce((a, h) => a + h + GAP, 0),
    k = Math.min(1, (100 - LEAST_BODY) / need),
    end = 100 - need * k,
    on = which => visible.filter(s => SIDES.has(s.position) && sideOf(s.position, odd) === which),
    half = (100 - COL_GAP) / 2
  const parts = facing
    ? [
        { role: 'body', at: box(100 - half, 0, 100, end) },
        { s: facing, at: box(0, 0, half, end) }
      ]
    : topParts(L, on('right'), on('left'), 0, end)
  let y = end
  rows.forEach(({ list, cols }, i) => {
    const y0 = y + GAP * k,
      y1 = y0 + heights[i] * k
    parts.push(...(list.length > 1 ? pairParts(L, list, y0, y1) : [{ s: list[0], at: box(0, y0, 100, y1), cols }]))
    y = y1
  })
  return parts
}

/**
 * @param {object} L פריסה
 * @param {(sec: object) => string} nameOf שם להצגה למדור
 * @param {(sec: object) => string} [colorOf] צבע המערכת
 */
export function layoutSketch(L, nameOf, colorOf = () => '') {
  const P = L.page
  const visible = visibleIn(L)
  const at = place => visible.filter(s => s.position === place)
  const margins = at('margin'),
    ends = at('end'),
    hidden = at('hidden')
  const pageW = 150
  const cellOf = part => {
    const cell = label(part.s ? nameOf(part.s) : 'הטקסט'),
      color = part.s && colorOf(part.s)
    if (color) cell.style.setProperty('--nc', color)
    if (part.s && SIDES.has(part.s.position)) cell.classList.add('ls-side')
    return named(cell, { role: 'note', ...part }, 100)
  }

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
    sheet.append(el('div', { class: 'ls-areas' }, ...pageParts(L, odd).map(cellOf)))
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
