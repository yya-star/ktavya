// @ts-check
// שערים של אבן ובניין: היכל, קשת אבנים וחומת העיר
import { BOOK, POMEGRANATE, ROSETTE } from '../../motifs.js'
import { box, curl, joined, leaf, pair, placed, repeated } from '../../strokes.js'

const num = v => String(Math.round(v * 100) / 100)
/** נקודה על קשת: מרכז הבסיס ב־(50, y), רדיוסים rx ו־ry, והזווית מהצד השמאלי */
const onArch = (y, rx, ry, deg) => {
  const a = (deg * Math.PI) / 180
  return num(50 - rx * Math.cos(a)) + ' ' + num(y - ry * Math.sin(a))
}
/** אבן של קשת, בין שתי זוויות */
const wedge = (from, to) =>
  `M${onArch(58, 31, 33, from)}L${onArch(58, 46, 48, from)}A46 48 0 0 1 ${onArch(58, 46, 48, to)}` +
  `L${onArch(58, 31, 33, to)}A31 33 0 0 0 ${onArch(58, 31, 33, from)}Z`
const WEDGE = 11.8 // מעלות לכל אבן; הנותר הוא אבן הראשה

/** קו המתאר של הקשת, עד אבן הראשה, בקטעים של האבנים עצמן: כך השניים נמתחים יחד כשהשער מתרחב */
const outline = (rx, ry) =>
  `M${onArch(58, rx, ry, 0)}` +
  Array.from({ length: 7 }, (_, i) => `A${rx} ${ry} 0 0 1 ${onArch(58, rx, ry, (i + 1) * WEDGE)}`).join('')

/** שורות של אבנים, כל שורה מוזזת מקודמתה */
const courses = (x, w, y, count, high) =>
  Array.from({ length: count }, (_, i) => {
    const top = y + i * high,
      cuts = i % 2 ? [0.5] : [0.28, 0.72]
    return (
      `M${num(x)} ${num(top)}H${num(x + w)}` +
      cuts.map(c => `M${num(x + w * c)} ${num(top)}V${num(top + high)}`).join('')
    )
  }).join('')
/** שיני חומה: רוחב השן, הרווח והגובה */
const merlons = (x, y, count, tooth, gap, high) =>
  `M${num(x)} ${num(y)}` +
  Array.from({ length: count }, (_, i) => {
    const at = x + i * (tooth + gap)
    return `V${num(y - high)}H${num(at + tooth)}V${num(y)}` + (i < count - 1 ? `H${num(at + tooth + gap)}` : '')
  }).join('')

/** @type {import('../../format.js').Piece[]} */
export const STONE_GATES = [
  {
    id: 'gate-temple',
    name: 'היכל וספר',
    group: 'build',
    kind: 'gate',
    box: [100, 150],
    mirror: true,
    stretch: { x: [24.5, 44.4], y: [54, 130] },
    open: [26, 45, 48, 92],
    paths: [
      { d: box(2, 144, 96, 4.5) + box(5, 139.8, 90, 4.2), w: 0.7, once: true },
      { d: box(7, 135.8, 17, 4), w: 0.6 },
      { d: 'M8.6 135.8C7.4 134.6 7.4 133 8.6 132H22.4C23.6 133 23.6 134.6 22.4 135.8Z', fill: true },
      { d: 'M9.6 132V50H21.4V132', w: 0.7 },
      { d: repeated('M12 130V53', 3, 2.33) + 'M19 130V53', w: 0.35 },
      // כותרת יונית: שני סלסולים ומדף
      { d: pair(joined('M15.5 44.4H9.2', curl(9.4, 47, 2.7, -94, -1.3)), 15.5), w: 0.6, round: true },
      { d: box(6.6, 41, 17.8, 2.2) + leaf(15.5, 50.4, -90, 5, 2.6), fill: true },
      { d: box(4, 29, 92, 12), w: 0.7, once: true },
      { d: 'M4 33H96', w: 0.4, once: true },
      { d: repeated(box(5.25, 35.6, 2, 3.2), 13, 3.5), fill: true },
      { d: box(2, 25.6, 96, 3.4), w: 0.7, once: true },
      { d: 'M30 25.6L50 9L70 25.6Z', w: 0.9, once: true },
      { d: 'M34.6 24L50 11.4L65.4 24Z', w: 0.35, once: true },
      ...placed(BOOK, { x: 50, y: 22.4, k: 4.2 }).map(s => ({ ...s, once: true })),
      { d: leaf(50, 9, -90, 6, 3) + leaf(49, 8.6, -140, 5, 2) + leaf(51, 8.6, -40, 5, 2), fill: true, once: true },
      { d: box(12, 23.4, 7, 2.2), fill: true },
      ...placed(POMEGRANATE, { x: 15.5, y: 19.6, k: 3.6 }),
      { d: pair(leaf(12.6, 23, 200, 5, 1.9, 1), 15.5), fill: true }
    ]
  },
  {
    id: 'gate-stones',
    name: 'קשת אבנים',
    group: 'build',
    kind: 'gate',
    box: [100, 150],
    mirror: true,
    stretch: { x: [21, 44], y: [70, 128] },
    open: [23, 48, 54, 90],
    paths: [
      { d: box(1.5, 143.5, 97, 5), w: 0.7, once: true },
      { d: outline(46, 48) + outline(31, 33), w: 0.8 },
      { d: [0, 2, 4, 6].map(i => wedge(i * WEDGE, (i + 1) * WEDGE)).join(''), fill: true },
      { d: [1, 3, 5].map(i => wedge(i * WEDGE, (i + 1) * WEDGE)).join(''), w: 0.6 },
      { d: 'M44.4 6.6H55.6L54 28.6H46Z', w: 0.9, once: true },
      ...placed(ROSETTE, { x: 50, y: 16.4, k: 3.6 }).map(s => ({ ...s, once: true })),
      // צמד עמודים דקים, ומדף משותף
      { d: box(2.4, 58, 18.6, 3.4) + box(2.4, 139.4, 18.6, 4.1), w: 0.7 },
      {
        d: [3.4, 12.6]
          .map(x => `M${x} 61.4H${x + 7.4}L${num(x + 6)} 67.4H${num(x + 1.4)}Z` + box(x, 136, 7.4, 3.4))
          .join(''),
        fill: true
      },
      { d: 'M4.8 67.4V136M9.4 67.4V136M14 67.4V136M18.6 67.4V136', w: 0.6 },
      { d: 'M7.1 70V134.6M16.3 70V134.6', w: 0.35, tone: 'light' }
    ]
  },
  {
    id: 'gate-city',
    name: 'חומה ומגדלים',
    group: 'build',
    kind: 'gate',
    box: [100, 150],
    mirror: true,
    stretch: { x: [25, 44], y: [78, 136] },
    open: [27, 62, 46, 80],
    paths: [
      { d: 'M1 148.4H99', w: 1.2, once: true },
      { d: merlons(2, 24, 4, 3.6, 2.2, 6) + 'V28H2V24', w: 0.7 },
      { d: 'M3.6 28V148M22.2 28V148', w: 0.8 },
      { d: courses(3.6, 18.6, 54, 11, 8.55), w: 0.35 },
      { d: 'M3.6 34H22.2', w: 0.4 },
      // חלון צר במגדל
      { d: 'M10.4 50V43A2.5 3 0 0 1 15.4 43V50Z', fill: true },
      { d: 'M8.8 51.6V43A4.1 4.8 0 0 1 17 43V51.6Z', w: 0.5 },
      // הקיר שמעל הפתח
      { d: merlons(22.2, 40, 5, 3.4, 2.37, 5) + 'H50', w: 0.7 },
      { d: 'M22.2 43H50M22.2 49.6H31M22.2 57H26M31 43V49.6M40 43V46.2', w: 0.4 },
      { d: 'M25 148V76A25 26 0 0 1 75 76V148', w: 0.9, once: true },
      { d: 'M27.4 148V76A22.6 23.6 0 0 1 72.6 76V148', w: 0.4, once: true }
    ]
  }
]
