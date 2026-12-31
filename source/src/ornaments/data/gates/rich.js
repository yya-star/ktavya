// @ts-check
// שערים עשירים: קשת אונות, ארון קודש וגפן מטפסת
import { CROWN, GRAPES, VINE_LEAF } from '../../motifs.js'
import { box, brush, circle, circles, curl, joined, leaf, pair, petals, placed, repeated } from '../../strokes.js'

const num = v => String(Math.round(v * 100) / 100)

/** קשת של אונות: count אונות על חצי אליפסה סביב (50, y), מהצד השמאלי לימני. בלי M בתחילתה */
const lobes = (y, rx, ry, count, sweep = 1) =>
  Array.from({ length: count }, (_, i) => {
    const at = j => {
        const a = (j * Math.PI) / count
        return [50 - (sweep ? 1 : -1) * rx * Math.cos(a), y - ry * Math.sin(a)]
      },
      [[x1, y1], [x2, y2]] = [at(i), at(i + 1)],
      r = num(Math.hypot(x2 - x1, y2 - y1) * 0.56)
    return `A${r} ${r} 0 0 ${sweep} ${num(x2)} ${num(y2)}`
  }).join('')

/** הגפן של השער: מיקומים לאורך העמוד השמאלי והקשת, מלמטה עד אמצע הקשת @returns {[number, number, number][]} */
const climb = (count, from, offset) =>
  Array.from({ length: count }, (_, i) => {
    const a = (((i + from) * 90) / count) * (Math.PI / 180),
      side = i % 2 ? 1 : -1,
      rx = 39 + side * offset,
      ry = 42 + side * offset
    return [
      50 - rx * Math.cos(a),
      54 - ry * Math.sin(a),
      side > 0 ? (a * 180) / Math.PI - 90 : (a * 180) / Math.PI + 90
    ]
  })

/** @type {import('../../format.js').Piece[]} */
export const RICH_GATES = [
  {
    id: 'gate-lobes',
    name: 'קשת אונות',
    group: 'build',
    kind: 'gate',
    box: [100, 150],
    mirror: true,
    stretch: { x: [19, 45], y: [74, 132] },
    open: [23, 48, 54, 92],
    paths: [
      { d: box(2, 2, 96, 146), w: 1, once: true },
      { d: box(4.2, 4.2, 91.6, 141.6), w: 0.4, once: true },
      { d: 'M4.2 15.6H95.8', w: 0.6, once: true },
      { d: [10, 20, 30, 40].map(x => petals(x, 9.9, 8, 0.9, 3.7, 1.5) + circle(x, 9.9, 0.6)).join(''), fill: true },
      { d: petals(50, 9.9, 8, 0.9, 3.7, 1.5) + circle(50, 9.9, 0.6), fill: true, once: true },
      { d: circles([15, 9.9, 0.8], [25, 9.9, 0.8], [35, 9.9, 0.8], [45, 9.9, 0.8]), fill: true, tone: 'light' },
      {
        // המשולשים שמעל הקשת: שטח מלא, והסלסולים פתוחים בו
        d:
          `M6.4 17.8H93.6V64H82${lobes(64, 32, 38, 9, 0)}H6.4Z` +
          pair(
            brush(joined('M9.6 58C8.4 48 9 38 13.4 32', curl(18.6, 34.4, 5.6, 205, 1.2)), 0.5, 1.3, 1.6, 1, 0.6) +
              brush(joined('M12.6 29.6C16 23 24 21 30 21.8', curl(29, 26, 4.2, -76, 1.15)), 0.6, 1.3, 1.3, 0.8, 0.5) +
              leaf(11.4, 27, -76, 6, 2.4, 0.6) +
              leaf(35.4, 21.4, 8, 7, 2, 0.6) +
              leaf(11.6, 45.4, 22, 5, 2, -0.6) +
              circles([18.4, 34.4, 1.1], [29, 26, 0.8], [45, 20.4, 0.7]),
            50
          ),
        fill: true,
        once: true
      },
      { d: `M20.4 64${lobes(64, 29.6, 35.4, 9)}`, w: 0.5, once: true },
      {
        d: box(6.4, 63.7, 13, 3.3) + 'M8 67H17.8L15.6 73.4H10.2Z' + box(8, 135, 9.8, 3.4) + box(6.4, 138.4, 13, 5.2),
        fill: true
      },
      { d: 'M10.2 74.6V135M15.6 74.6V135', w: 0.7 },
      { d: 'M12 76V133.6M13.8 76V133.6', w: 0.3 }
    ]
  },
  {
    id: 'gate-ark',
    name: 'ארון קודש',
    group: 'vessels',
    kind: 'gate',
    box: [100, 150],
    mirror: true,
    stretch: { x: [22, 38], y: [66, 130] },
    open: [24, 60, 52, 76],
    paths: [
      { d: box(2, 144, 96, 4.5) + box(5, 139.8, 90, 4.2), w: 0.7, once: true },
      { d: box(6.4, 135.8, 14.2, 4) + box(6.4, 50, 14.2, 3), fill: true },
      { d: 'M8.4 53V135.8M18.6 53V135.8', w: 0.7 },
      // ענף שמטפס על העמוד
      {
        d: 'M13.5 134C20 130 20 126 13.5 122S7 114 13.5 110S20 102 13.5 98S7 90 13.5 86S20 78 13.5 74S7 66 13.5 62C16 60.4 17 58.6 16.6 56',
        w: 0.5
      },
      {
        d: [0, 1, 2]
          .map(i => 118 - i * 24)
          .map(
            y =>
              leaf(9.4, y, -50, 6, 2.2) +
              leaf(17.6, y + 12, -130, 6, 2.2) +
              leaf(12.6, y + 5, 128, 4.4, 1.7) +
              leaf(14.6, y - 7, 52, 4.4, 1.7)
          )
          .join(''),
        fill: true
      },
      { d: box(4, 41, 92, 9), w: 0.7, once: true },
      { d: box(2, 38, 96, 3), fill: true, once: true },
      { d: repeated(leaf(8, 49, -90, 6.6, 2.6), 8, 5.3), fill: true },
      { d: leaf(50, 49, -90, 6.6, 2.6), fill: true, once: true },
      { d: repeated(circle(10.65, 47.6, 0.6), 8, 5.3), fill: true, tone: 'light' },
      // הכתר בין שני סלסולים
      ...placed(CROWN, { x: 50, y: 36.4, k: 8.8 }).map(s => ({ ...s, once: true })),
      {
        d: brush(joined('M5 37C14 36.4 24 33 29.6 25', curl(24.6, 21.4, 6.2, 36, -1.2)), 0.8, 2.2, 2.6, 1.6, 0.8),
        fill: true
      },
      {
        d: brush(joined('M20 36.6C27 36 32 33 34.6 29', curl(33.2, 26, 3.3, 65, -1.1)), 0.4, 1.2, 1.2, 0.6),
        fill: true
      },
      {
        d:
          circles([24.8, 21.4, 1.5], [33.2, 26, 0.9]) +
          leaf(9, 35.6, -52, 9, 3.2, 1) +
          leaf(15.6, 33.4, -76, 7, 2.6, 1),
        fill: true
      },
      // הפרוכת: שלושה קפלים וגדיל
      { d: 'M21 50.4C22 60 38 60 40.6 50.4M21 50.4C24 56.4 36 56.4 40.6 50.4', w: 0.6 },
      { d: 'M40.6 50.4C42 60 58 60 59.4 50.4M40.6 50.4C44 56.4 56 56.4 59.4 50.4', w: 0.6, once: true },
      { d: circle(40.6, 52, 1) + 'M40 53H41.2L42 59.6H39.2Z' + 'M20.6 50.4H22L23.4 62H20.6Z', fill: true }
    ]
  },
  {
    id: 'gate-vine',
    name: 'גפן מטפסת',
    group: 'botanic',
    kind: 'gate',
    box: [100, 150],
    mirror: true,
    stretch: { x: [22, 46], y: [62, 128] },
    open: [23, 40, 54, 98],
    paths: [
      { d: 'M9 134V54A41 44 0 0 1 91 54V134M13 134V54A37 40 0 0 1 87 54V134', w: 0.6, once: true },
      {
        d:
          'M11 134C16.6 128 16.6 122 11 116S5.4 104 11 98S16.6 86 11 80S5.4 68 11 62C15 57.6 14.6 50 12.6 46C10.6 40 14.6 34 19 32.6' +
          'C24 31 23.6 24.6 26 20.6C28.6 16.6 34 19 38 15.6C42 12.6 45 12 50 12',
        w: 0.8,
        round: true
      },
      ...[128, 110, 92, 74].flatMap((y, i) =>
        placed(VINE_LEAF, i % 2 ? { x: 7.6, y, deg: -62, k: 3.2 } : { x: 14.6, y, deg: 62, k: 3.2 })
      ),
      ...[118.6, 82.6].flatMap(y => placed(GRAPES, { x: 6.4, y, k: 1.9 })),
      ...placed(GRAPES, { x: 16.2, y: 100, k: 1.9 }),
      ...climb(5, 0.6, 2.6)
        .slice(0, 4)
        .flatMap(([x, y, deg]) => placed(VINE_LEAF, { x, y, deg, k: 3.2 })),
      ...placed(GRAPES, { x: 24.6, y: 29, k: 2.1 }),
      ...placed(GRAPES, { x: 38.4, y: 18.6, k: 2.1 }),
      ...placed(GRAPES, { x: 50, y: 14.4, k: 2.8 }).map(s => ({ ...s, once: true })),
      { d: pair(leaf(50, 13, 196, 9, 3.4, 1), 50) + leaf(50, 11.6, -90, 8, 3.4), fill: true, once: true },
      // כדים
      { d: box(3, 133, 16, 2.6) + box(6, 145.8, 10, 2.6), fill: true },
      { d: 'M4.6 135.6C3.6 141 6 144.6 8.6 145.8H13.4C16 144.6 18.4 141 17.4 135.6Z', w: 0.7 },
      { d: repeated(leaf(7, 144, -90, 6.4, 2), 3, 4), fill: true },
      { d: 'M19 148.4H81', w: 0.6, once: true }
    ]
  }
]
