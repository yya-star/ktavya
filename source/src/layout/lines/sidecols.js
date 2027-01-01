// שורות הפתיחה והטורים שבצדי הגוף (around.js). הגובה נמדד מתחילת הגוף: טור שהתחיל ליד שורות הפתיחה של השני, או
// לפני הרווח שמעל הגוף, מתחיל בגובה שלילי (start). פירוש שהשני חסר בעמוד יכול לעמוד בשני הצדדים (solo): שורות הפתיחה
// שלו לכל רוחב העמוד, ומתחתיהן השורות ממלאות את הטור שלו ואחריו את הטור השני
import { unitsOf, asArea } from './notes.js'

const FIT = 0.05,
  GAP_LEAST = 0.6 // המרווח שמתחת לגוף הוא שורה של הפירוש, ולפחות החלק הזה ממנה

/** @param {any} flow @param {number[]} need @param {boolean} body יש בעמוד גוף */
export function makeSides({ at, lanes, height, C }, need, body) {
  const A = C.around,
    out = {
      crown: null,
      crownH: 0,
      lead: 0,
      heads: null,
      solo: -1,
      from: [at.lanes[0], at.lanes[1]],
      cols: [null, null]
    }
  if (!body) return out
  const on = i => out.from[i].n < need[i],
    both = on(0) && on(1)
  if (A.heads && A.heads.spec.some((s, i) => s.name && on(i))) {
    out.heads = A.heads.spec.map((s, i) => (on(i) ? s : null))
    out.crownH = A.heads.h
  }
  if (!both && (on(0) || on(1)) && A.solo[on(0) ? 0 : 1]) {
    const i = on(0) ? 0 : 1
    if (A.crown[i]) {
      const { wide } = A.pair.lanes[i],
        crown = openingLines(wide, out.from[i], need[i], A.crown[i])
      out.crown = [0, 1].map(k => (k === i ? crown : null))
      out.lead = A.crownAfter * crown.units[0].line.h
      out.crownH += crown.h + out.lead
      out.from[i] = crown.end
    }
    return Object.assign(out, { solo: i, cols: twoColumns(lanes[i], out, A, need[i], height, i) })
  }
  let starts = [0, 0]
  if (both && A.crown.some(Boolean)) {
    out.crown = [0, 1].map(i => {
      if (!A.crown[i]) return null
      return openingLines(A.pair.lanes[i].side, out.from[i], need[i], A.crown[i])
    })
    const heights = out.crown.map(c => c?.h || 0),
      tall = Math.max(...heights)
    out.lead = A.crownAfter * Math.max(...out.crown.map(c => c?.units[0].line.h || 0))
    if (A.crown[0] === A.crown[1]) starts = [-out.lead, -out.lead]
    else starts = heights.map(h => h - tall - out.lead)
    out.crownH += tall + out.lead
    out.from = out.crown.map((c, i) => c?.end || out.from[i])
  }
  for (const i of [0, 1]) {
    if (!on(i)) continue
    const title = A.titles[i] && !out.crown ? A.titles[i] : '',
      top = starts[i] + (title ? A.title : 0),
      most = height - out.crownH - top,
      { units } = unitsOf(lanes[i], out.from[i], need[i], most, !!out.crown?.[i])
    const { k, h } = filled(units, 0, most),
      done = k > 0 && k === units.length && units[k - 1].end.n >= need[i]
    out.cols[i] = { units: units.slice(0, k), title, start: starts[i], top, end: done ? top + h : Infinity }
  }
  return out
}

function openingLines(lane, from, need, count) {
  const { units } = unitsOf(lane, from, need, count * 60)
  return asArea(units.slice(0, count), lane)
}

function filled(units, from, most) {
  let k = from,
    h = 0
  while (k < units.length && h + units[k].h <= most + FIT) h += units[k++].h
  return { k, h }
}

// פירוש אחד בשני הטורים: גבהים שווים ככל האפשר, והראשון לא קצר מהשני
function twoColumns(lane, sides, A, need, height, i) {
  const title = (!sides.heads && !sides.crown && A.titles[i]) || '',
    start = -sides.lead,
    top = start + (title ? A.title : 0),
    most = height - sides.crownH - top,
    { units } = unitsOf(lane, sides.from[i], need, 2 * most, !!sides.crown),
    ends = units.length > 0 && units.at(-1).end.n >= need
  let first = filled(units, 0, most),
    second = filled(units, first.k, most)
  const done = ends && second.k === units.length
  if (done) {
    const total = units.reduce((a, u) => a + u.h, 0)
    let k = 0,
      h = 0
    while (k < units.length && h < total - h - FIT) h += units[k++].h
    if (h <= most + FIT) {
      first = { k, h }
      second = { k: units.length, h: total - h }
    }
  }
  const col = (from, { k, h }, name) =>
    k > from
      ? { units: units.slice(from, k), title: name, start, top, end: done ? top + h : Infinity, rest: units }
      : null
  const parts = [col(0, first, title), col(first.k, second, '')]
  return i ? parts.reverse() : parts
}

/** הטורים עד הגובה depth */
export function colsTo(sides, depth, lanes) {
  const { cols, solo } = sides
  if (solo < 0 || depth === Infinity) return cols.map((c, i) => c && upTo(c, depth, lanes[solo < 0 ? i : solo]))
  // העמוד נגמר לפני שהטורים מתאזנים: הראשון יורד עד הסוף, והשני ממשיך ממנו
  const out = [null, null],
    one = cols[solo]
  if (!one) return out
  const { rest } = one,
    first = upTo({ ...one, units: rest }, depth, lanes[solo])
  out[solo] = first
  if (first && first.units.length < rest.length)
    out[1 - solo] = upTo({ ...one, title: '', units: rest.slice(first.units.length) }, depth, lanes[solo])
  return out
}
function upTo(col, depth, lane) {
  const { k, h } = filled(col.units, 0, depth - col.top)
  if (!k) return null
  return { ...asArea(col.units.slice(0, k), lane), title: col.title, start: col.start, bottom: col.top + h }
}

/** עד איפה הגיע כל פירוש בטורים */
export function endsOf({ solo, from }, cols) {
  if (solo < 0) return cols.map((c, i) => c?.end || from[i])
  const out = from.slice()
  out[solo] = (cols[1 - solo] || cols[solo])?.end || from[solo]
  return out
}

/** איפה נגמרים הטורים שממשיכים מתחת לגוף, או 0 כשאין כאלה. least – המקום שצריך מתחת לגוף לשומר הדף שלו;
 * exact – הרווח הוא בדיוק least, גם באמצע שורה של הטור: השורות שלו מתרווחות מעט עד ההמשך */
export function under(sides, low, line, least = 0, exact = false) {
  if (!low) return 0
  const gap = Math.max(GAP_LEAST * line, least)
  let base = 0
  for (const c of sides.cols) {
    if (!c || c.end <= low + FIT) continue
    let y = c.top
    for (const u of c.units) {
      if (y >= low + gap) break
      y += u.h
    }
    if (y >= low + gap) base = Math.max(base, exact ? low + gap : y)
  }
  return base
}
