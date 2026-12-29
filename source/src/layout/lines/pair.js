// זוג ביאורים זה לצד זה (משנה ברורה): כשהקצר נגמר, הארוך ממשיך בטור שלו עוד מעט, כדי שיהיה מרווח מתחת לקצר, ומשם
// לרוחב העמוד. בארוך עצמו אין מרווח במעבר, כדי שיהיה ברור איזה ביאור ממשיך. כשההמשך עובר לעמוד הבא אין מה להפריד,
// ושני הטורים נגמרים באותו קו.
// השורות של ההמשך נשברות מחדש מהמילה שבה הטור הצר נעצר, ולכן השורה הצרה האחרונה תמיד מלאה – ובביאורים ברצף
// ביאור שנגמר בה, הבא אחריו ממשיך באותה שורה
import { unitsOf, fillArea, asArea, depth, evenEnds, Stream } from './notes.js'

const FIT = 0.05,
  TITLE_ROOM = 40, // פחות מזה – בלי שמות המדורים
  LINE_SLACK = 0.4, // כשהמרווח נקבע בשורות: כמה משורה מותר שיחסר
  LEAST_BELOW = 0.8 // החלק הקטן ביותר מהמרווח שמתחת לקצר; את היתר משלים הרווח בין השורות

const TILTS = [0.62, 0.38, 0.72, 0.28] // החלק של הטור הימני מרוחב הזוג

/** הזוג בחלוקות רוחב אחרות: כשביאור לא נכנס בטור שלו והעמוד נשאר קצר, הטור שלו מתרחב על חשבון השני
 * @param {any} pair */
export function tilted(pair) {
  if (pair.lanes.some(l => !l.side)) return []
  pair.tilted ||= TILTS.map(part => {
    const room = pair.lanes[0].side.stream.width + pair.lanes[1].side.stream.width,
      widths = [part, 1 - part],
      lanes = pair.lanes.map((l, i) => ({
        ...l,
        side: { ...l.side, stream: new Stream(l.side.notes, l.side.m, room * widths[i]) }
      }))
    return { ...pair, widths, lanes, slant: true }
  })
  return pair.tilted
}

/** @typedef {{ side: any, half: any, wide: any }} PairLane אותם ביאורים בשלושה רוחבים: בטור של הזוג, בשני טורים כשהמדור
 * לבדו בעמוד, ולרוחב העמוד
 * @param {{ lanes: PairLane[], widths: number[], gap: number, below: number, lines?: number, titles: string[], title: number, tops: any, expand: boolean, solo: string,
 *   align: boolean }} pair
 * @param {{ n: number, l: number }[]} at @param {number[]} need @param {number} room
 * @param {boolean} [after] יש אזור מעל הזוג
 * @returns {{ bands: any[], h: number, got: any[] } | null} */
export function fillPair(pair, at, need, room, after = false) {
  const on = [0, 1].filter(i => at[i].n < need[i])
  if (!on.length) return null
  const bands = [],
    got = [null, null],
    alone = on.length === 1 && pair.solo === 'cols',
    slant = pair.slant && !alone ? pair.widths : null, // השמות מעל הטורים, גם כשהם לא שווים
    names = pair.titles.map((t, i) => (on.includes(i) ? t : ''))
  let y = pair.head ? pair.headHeight : 0
  if (names.some(Boolean) && room - y > TITLE_ROOM) {
    bands.push({
      ...{
        kind: 'flow-titles',
        looks: alone ? [pair.looks?.[on[0]]] : pair.looks,
        titles: alone ? [names[on[0]]] : names
      },
      ...{ gap: pair.gap, widths: slant }
    })
    y += pair.title
  }
  const add = (kind, widths, cols, h, spread) => {
    y += topOf(kind) + h
    bands.push({ kind, widths, cols, spread, gap: kind === 'flow-pair' ? pair.gap : null })
  }
  const topOf = kind => pair.tops[kind][bands.length || after || pair.head ? 'after' : 'first']
  const whole = (i, view, kind, from = at[i], joined = false) => {
    const r = fillArea(view, from, need[i], room - y - topOf(kind), joined, pair.align)
    if (r) add(kind, Array(view.cols).fill(1), r.cols, r.h, r.spread)
    return r
  }

  if (alone) got[on[0]] = whole(on[0], pair.lanes[on[0]].half, 'flow-bottom flow-ncols')
  else if (on.length === 1 && pair.expand) got[on[0]] = whole(on[0], pair.lanes[on[0]].wide, 'flow-wide')
  else {
    const free = room - y - topOf('flow-pair')
    const sides = pair.expand ? even(pair, at, need, free) : on.map(i => side(pair, i, at, need, free))
    let filled = sides.filter(s => s?.got)
    if (filled.length) {
      let ends = false, // ההמשך של הארוך רק בעמוד הבא
        fit = align(filled, free, pair.align, under(pair, filled.find(s => s.more)?.units).full)
      const long = filled.find(s => s.more)
      if (long && pair.below) {
        const left = room - y - topOf('flow-pair') - fit.h - pair.tops['flow-wide'].after
        if (!fillArea(pair.lanes[long.i].wide, long.got.end, need[long.i], left, true)) {
          ends = true
          filled = ending(pair, filled, need, free)
          fit = align(filled, free, pair.align, 0)
        }
      }
      const { spread, h } = fit
      const cols = [[], []],
        spreads = [0, 0]
      filled.forEach((s, k) => {
        got[s.i] = s.got
        cols[s.i] = s.got.cols[0]
        spreads[s.i] = spread[k]
      })
      add('flow-pair', pair.widths, cols, h, spreads)
      const rest = !ends && filled.find(s => s.more)
      if (rest) {
        const r = whole(rest.i, pair.lanes[rest.i].wide, 'flow-wide', rest.got.end, true)
        // השורות של אותו ביאור בטור הצר ובהמשך נספרות יחד
        if (r) got[rest.i] = { end: r.end, shown: r.shown + (r.end.n === rest.got.end.n ? rest.got.shown : 0) }
      }
    }
  }
  if (!got.some(Boolean)) return null
  if (pair.head) bands[0].head = pair.head
  return { bands, h: y, got }
}

// טור אחד של הזוג, עד סוף המקום
function side(pair, i, at, need, room) {
  const view = pair.lanes[i].side,
    got = fillArea(view, at[i], need[i], room)
  return { i, got }
}

// שני הטורים עד סוף הקצר, ובארוך גם המרווח שמתחתיו. בלי מרווח – מספר השורות שהכי קרוב לגובה הקצר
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
    const past = depth(long.units.slice(0, k)) - target,
      off = Math.abs(past)
    if (best && !pair.below && off > best.off) break
    best = { k, off }
    if (pair.below && past >= under(pair, [u]).least) break
  }
  if (!best) return [{ i: short.i, got: asArea(short.units, pair.lanes[short.i].side) }]
  const part = long.units.slice(0, best.k)
  return [
    { i: short.i, units: short.units, got: asArea(short.units, pair.lanes[short.i].side) },
    {
      i: long.i,
      units: part,
      all: long.units,
      got: asArea(part, pair.lanes[long.i].side),
      more: part.at(-1).end.n < need[long.i]
    }
  ]
}

// כמה הארוך יורד מתחת לקצר: pair.lines שורות שלו, ובלי זה המרווח שבמ״מ. least – המעט שמספיק
function under(pair, units) {
  if (!pair.lines || !units?.length) return { full: pair.below, least: pair.below * LEAST_BELOW }
  const step = units.at(-1).line.h
  return { full: pair.lines * step, least: (pair.lines - LINE_SLACK) * step }
}

// הארוך ממשיך רק בעמוד הבא: כמה שיותר שורות שלו שאפשר לסיים איתן באותו קו כמו הקצר, ואם אין – הכי קרוב לקצר
function ending(pair, sides, need, room) {
  const long = sides.find(s => s.all),
    short = sides.find(s => s !== long)
  if (!short) return sides
  const { stream } = pair.lanes[long.i].side,
    target = depth(short.units)
  let near = null
  for (let k = long.all.length; k > 0; k--) {
    const part = long.all.slice(0, k),
      last = part[k - 1]
    if (part.reduce((a, u) => a + u.h, 0) > room + FIT) continue
    // לא משאירים להמשך שורה בודדת של ביאור
    if (last.end.l && last.shown > 2 && stream.oneLeft(last.end.n, last.end.l)) continue
    const off = Math.abs(depth(part) - target),
      now = [
        short,
        { i: long.i, units: part, got: asArea(part, pair.lanes[long.i].side), more: last.end.n < need[long.i] }
      ]
    if (off < FIT || align(now, room, pair.align, 0).spread.some(Boolean)) return now
    if (near && off > near.off) break
    near = { off, now }
  }
  return near?.now || sides
}

// תוספת בין השורות, כדי ששני הטורים ייגמרו באותו קו בסיס, ואם הארוך ממשיך לרוחב העמוד – כדי שהמרווח שמתחת לקצר
// יהיה below. הפרש גדול מדי נשאר כמו שהוא
function align(sides, room, on, below) {
  const units = sides.map(s => s.units || s.got.units),
    goesOn = sides.some(s => s.more)
  if (on && sides.length > 1)
    return evenEnds(
      units,
      room,
      sides.map(s => (goesOn && !s.more ? below : 0))
    )
  return { spread: units.map(() => 0), h: Math.max(...units.map(list => list.reduce((a, u) => a + u.h, 0))) }
}
