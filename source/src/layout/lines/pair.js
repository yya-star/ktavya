// זוג ביאורים זה לצד זה (משנה ברורה): שני הטורים נגמרים יחד, ומה שנשאר מהארוך ממשיך מתחתם לרוחב העמוד.
// השורות של ההמשך נשברות מחדש מהמילה שבה הטור הצר נעצר, ולכן השורה הצרה האחרונה תמיד מלאה – ובביאורים ברצף
// ביאור שנגמר בה, הבא אחריו ממשיך באותה שורה
import { unitsOf, fillArea, asArea } from './notes.js'

const FIT = 0.05,
  TITLE_ROOM = 40, // פחות מזה – בלי שמות המדורים
  LINE_PART = 0.08, // כמה מותר לרווח בין השורות כדי שהטורים ייגמרו באותו קו: חלק מגובה השורה
  LINE_MAX = 1.8 // ולכל היותר בפיקסלים

/** @typedef {{ side: any, half: any, wide: any }} PairLane אותם ביאורים בשלושה רוחבים: בטור של הזוג, בשני טורים כשהמדור
 * לבדו בעמוד, ולרוחב העמוד
 * @param {{ lanes: PairLane[], widths: number[], gap: number, titles: string[], title: number, tops: any, expand: boolean, solo: string,
 *   align: boolean }} pair
 * @param {{ n: number, l: number }[]} at @param {number[]} need @param {number} room
 * @returns {{ bands: any[], h: number, got: any[] } | null} */
export function fillPair(pair, at, need, room) {
  const on = [0, 1].filter(i => at[i].n < need[i])
  if (!on.length) return null
  const bands = [],
    got = [null, null],
    alone = on.length === 1 && pair.solo === 'cols',
    names = pair.titles.map((t, i) => (on.includes(i) ? t : ''))
  let y = 0
  if (names.some(Boolean) && room > TITLE_ROOM) {
    bands.push({ kind: 'flow-titles', titles: alone ? [names[on[0]]] : names, gap: pair.gap })
    y = pair.title
  }
  const add = (kind, widths, cols, h, spread) => {
    y += topOf(kind) + h
    bands.push({ kind, widths, cols, spread, gap: kind === 'flow-pair' ? pair.gap : null })
  }
  const topOf = kind => pair.tops[kind][bands.length ? 'after' : 'first']
  const whole = (i, view, kind, from = at[i], joined = false) => {
    const r = fillArea(view, from, need[i], room - y - topOf(kind), joined)
    if (r) add(kind, Array(view.cols).fill(1), r.cols, r.h)
    return r
  }

  if (alone) got[on[0]] = whole(on[0], pair.lanes[on[0]].half, 'flow-bottom flow-ncols')
  else if (on.length === 1 && pair.expand) got[on[0]] = whole(on[0], pair.lanes[on[0]].wide, 'flow-wide')
  else {
    const free = room - y - topOf('flow-pair')
    const sides = pair.expand ? even(pair, at, need, free) : on.map(i => side(pair, i, at, need, free))
    const filled = sides.filter(s => s?.got)
    if (filled.length) {
      const { spread, h } = align(filled, free, pair.align)
      const cols = [[], []],
        spreads = [0, 0]
      filled.forEach((s, k) => {
        got[s.i] = s.got
        cols[s.i] = s.got.cols[0]
        spreads[s.i] = spread[k]
      })
      add('flow-pair', pair.widths, cols, h, spreads)
      const rest = filled.find(s => s.more)
      if (rest) {
        const r = whole(rest.i, pair.lanes[rest.i].wide, 'flow-wide', rest.got.end, true)
        // השורות של אותו ביאור בטור הצר ובהמשך נספרות יחד
        if (r) got[rest.i] = { end: r.end, shown: r.shown + (r.end.n === rest.got.end.n ? rest.got.shown : 0) }
      }
    }
  }
  return got.some(Boolean) ? { bands, h: y, got } : null
}

// טור אחד של הזוג, עד סוף המקום
function side(pair, i, at, need, room) {
  const view = pair.lanes[i].side,
    got = fillArea(view, at[i], need[i], room)
  return { i, got }
}

// שני הטורים עד סוף הקצר: בטור הארוך מספר השורות שהכי קרוב לגובה הזה
function even(pair, at, need, room) {
  const sides = [0, 1].map(i => {
    const { units } = unitsOf(pair.lanes[i].side, at[i], need[i], room)
    let h = 0,
      k = 0
    while (k < units.length && h + units[k].h <= room + FIT) h += units[k++].h
    return { i, units, h, done: k > 0 && k === units.length && units[k - 1].end.n >= need[i] }
  })
  const done = sides.filter(s => s.done).sort((a, b) => a.h - b.h)
  // שניהם ממשיכים לעמוד הבא
  if (!done.length) return [0, 1].map(i => side(pair, i, at, need, room))
  const short = done[0],
    long = sides.find(s => s !== short)
  const target = depth(short.units)
  let k = 0,
    h = 0,
    best = null
  for (const u of long.units) {
    if (h + u.h > room + FIT) break
    h += u.h
    k++
    const off = Math.abs(target - depth(long.units.slice(0, k)))
    if (best && off > best.off) break
    best = { k, off }
  }
  if (!best) return [{ i: short.i, got: asArea(short.units, pair.lanes[short.i].side) }]
  const part = long.units.slice(0, best.k)
  return [
    { i: short.i, units: short.units, got: asArea(short.units, pair.lanes[short.i].side) },
    { i: long.i, units: part, got: asArea(part, pair.lanes[long.i].side), more: part.at(-1).end.n < need[long.i] }
  ]
}

// מראש הטור עד קו הבסיס של השורה האחרונה
const depth = units => units.reduce((a, u, i) => a + (i + 1 < units.length ? u.h : u.h - u.line.h + u.line.base), 0)

// תוספת בין השורות של הטור הקצר, כדי ששני הטורים ייגמרו באותו קו בסיס. הפרש גדול מדי נשאר כמו שהוא
function align(sides, room, on) {
  const units = sides.map(s => s.units || s.got.units),
    heights = units.map(list => list.reduce((a, u) => a + u.h, 0)),
    depths = units.map(depth),
    target = Math.max(...depths)
  const spread = units.map((list, i) => {
    const gaps = list.length - 1,
      each = gaps ? (target - depths[i]) / gaps : 0,
      most = Math.min(LINE_MAX, LINE_PART * Math.min(...list.map(u => u.line.h)))
    return on && sides.length > 1 && each > FIT / 10 && each <= most && heights[i] + each * gaps <= room + FIT
      ? each
      : 0
  })
  return { spread, h: Math.max(...heights.map((h, i) => h + spread[i] * (units[i].length - 1))) }
}
