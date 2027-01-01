// © רושם
// @ts-check
// פינות של קווים, צורות גאומטריות ופרטי בניין
import { ROSETTE } from '../../motifs.js'
import { box, circle, circles, diag, diamond, leaf, petals, placed, star } from '../../strokes.js'

const at = (r, deg) => point(r, deg).join(' ')

/** @type {import('../../format.js').Piece[]} */
export const GEOMETRIC_CORNERS = [
  {
    id: 'corner-binding',
    name: 'פינת כריכה',
    group: 'geometric',
    kind: 'corner',
    border: true,
    box: [40, 40],
    size: 26,
    paths: [
      {
        // לוח מתכת של כריכה עתיקה: השוליים מקושתים, והעיטור פתוח בתוכו
        d:
          'M0 0H39C37.6 5 33 7 28.4 6.4C28.6 12 25 16.4 19.4 17C17.4 17.4 17.4 17.4 17 19.4C16.4 25 12 28.6 6.4 28.4C7 33 5 37.6 0 39Z' +
          petals(9, 9, 8, 1.8, 5.6, 2.2) +
          circle(9, 9, 1) +
          diag(leaf(17.4, 6.6, 20, 7, 2.6, -0.8) + circle(32.6, 3, 0.9)) +
          circles([3, 3, 0.8], [15.2, 15.2, 0.9]),
        fill: true
      }
    ]
  },
  {
    id: 'corner-nested',
    name: 'קווים מקוננים',
    group: 'geometric',
    kind: 'corner',
    border: true,
    box: [40, 40],
    size: 24,
    paths: [
      { d: 'M2 39V2H39', w: 1.4 },
      { d: 'M6 33V6H33M10 27V10H27V17H17V27Z', w: 0.7 },
      { d: diamond(13.5, 13.5, 2) + diag(diamond(36.4, 6, 1.4)) + diamond(21, 21, 1.6), fill: true }
    ]
  },
  {
    id: 'corner-fan',
    name: 'מניפה',
    group: 'geometric',
    kind: 'corner',
    border: true,
    box: [40, 40],
    size: 22,
    paths: [
      { d: 'M2 39V2H39', w: 1.4 },
      { d: `M${at(24, 0)}A24 24 0 0 1 ${at(24, 90)}`, w: 0.9 },
      { d: `M${at(26.6, 0)}A26.6 26.6 0 0 1 ${at(26.6, 90)}`, w: 0.4 },
      { d: `M3 3H9A6 6 0 0 1 3 9Z`, fill: true },
      { d: [9, 27, 45, 63, 81].map(a => leaf(...point(8, a), a, 14.4, 3.8)).join(''), fill: true },
      { d: [18, 36, 54, 72].map(a => circle(...point(21, a), 0.7)).join(''), fill: true },
      { d: diag(circles([33, 5.4, 0.8], [36, 5.4, 0.5])), fill: true }
    ]
  },
  {
    id: 'corner-star',
    name: 'מגן דוד וקווים',
    group: 'geometric',
    kind: 'corner',
    border: true,
    box: [40, 40],
    size: 24,
    paths: [
      { d: 'M2 39V20.4M20.4 2H39', w: 1.1 },
      { d: 'M5 36V20M20 5H36', w: 0.4 },
      { d: circle(10.6, 10.6, 9.4), w: 1.1 },
      { d: star(10.6, 10.6, 6.8), w: 1 },
      { d: circle(10.6, 10.6, 1.4) + diag(diamond(38, 5, 1.3)), fill: true },
      { d: leaf(17.6, 17.6, 45, 7, 2.6), fill: true }
    ]
  },
  {
    id: 'corner-stones',
    name: 'אבני פינה',
    group: 'build',
    kind: 'corner',
    border: true,
    box: [40, 40],
    size: 24,
    paths: [
      { d: 'M1 1H39V13H27V27H13V39H1ZM1 13H13V27M13 1V13H27V1M1 27H13', w: 0.9 },
      {
        d:
          box(2.8, 2.8, 8.4, 8.4) +
          diag(box(14.8, 2.8, 10.4, 8.4) + box(28.8, 2.8, 8.4, 8.4)) +
          box(14.8, 14.8, 10.4, 10.4),
        w: 0.5,
        tone: 'light'
      },
      ...placed(ROSETTE, { x: 7, y: 7, k: 3.2 })
    ]
  },
  {
    id: 'corner-lattice',
    name: 'סבכה',
    group: 'geometric',
    kind: 'corner',
    border: true,
    box: [40, 40],
    size: 24,
    paths: [
      { d: 'M2 39V2H39', w: 1.2 },
      { d: 'M4.6 33V4.6H33ZM11.6 4.6V26M18.6 4.6V19M25.6 4.6V12M4.6 11.6H26M4.6 18.6H19M4.6 25.6H12', w: 0.45 },
      {
        d: [
          [8.1, 8.1],
          [15.1, 8.1],
          [22.1, 8.1],
          [8.1, 15.1],
          [8.1, 22.1],
          [15.1, 15.1]
        ]
          .map(([x, y]) => diamond(x, y, 2))
          .join(''),
        fill: true
      }
    ]
  }
]

/** נקודה במרחק r מקודקוד המניפה @returns {[number, number]} */
function point(r, deg) {
  const a = (deg * Math.PI) / 180,
    round = v => Math.round(v * 100) / 100
  return [round(3 + r * Math.cos(a)), round(3 + r * Math.sin(a))]
}
