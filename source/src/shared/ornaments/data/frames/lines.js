// © רושם
// @ts-check
// מסגרות של קווים, עם פינה עדינה
import { circle, diag, diamond, elbow, leaf, petals } from '../../strokes.js'

/** @type {import('../../format.js').Frame[]} */
export const LINE_FRAMES = [
  {
    id: 'frame-notch',
    name: 'קו כפול ופינה מדורגת',
    group: 'lines',
    kind: 'frame',
    border: true,
    band: 8,
    size: 4.5,
    inner: 7,
    rules: [{ at: 0.6, w: 1.2 }],
    lines: [
      { at: 3.2, w: 0.45 },
      { at: 5.6, w: 0.45, tone: 'light' }
    ],
    corner: {
      box: [18, 18],
      paths: [
        { d: 'M3.2 18V9.6H9.6V3.2H18', w: 0.45 },
        { d: 'M5.6 18V12H12V5.6H18', w: 0.45, tone: 'light' },
        { d: diamond(5.4, 5.4, 2.1), fill: true }
      ]
    }
  },
  {
    id: 'frame-sprig',
    name: 'קו עבה וענפיף',
    group: 'lines',
    kind: 'frame',
    border: true,
    band: 6,
    size: 4,
    inner: 5,
    rules: [
      { at: 1, w: 2 },
      { at: 3.6, w: 0.45 }
    ],
    corner: {
      box: [20, 20],
      paths: [
        { d: leaf(5.6, 5.6, 45, 9, 3.4), fill: true },
        { d: diag(leaf(6.6, 5.6, 12, 10.5, 2.8, 1)), fill: true },
        { d: diag(leaf(15.6, 6.4, 4, 5, 1.6, 0.4)) + circle(16.6, 16.6, 0.9), fill: true, tone: 'light' }
      ]
    }
  },
  {
    id: 'frame-round',
    name: 'פינות מעוגלות',
    group: 'lines',
    kind: 'frame',
    border: true,
    band: 8,
    size: 5,
    lines: [
      { at: 0.7, w: 1.1 },
      { at: 3.2, w: 0.45 },
      { at: 5, w: 0.45, tone: 'light' }
    ],
    corner: {
      box: [16, 16],
      paths: [
        { d: 'M.7 16V15A14 14 0 0 1 15 .7H16', w: 1.1 },
        { d: 'M3.2 16V15A11.8 11.8 0 0 1 15 3.2H16', w: 0.45 },
        { d: 'M5 16V15A10 10 0 0 1 15 5H16', w: 0.45, tone: 'light' },
        { d: leaf(4.4, 4.4, 225, 5, 2), fill: true },
        { d: diag(leaf(6, 3, 188, 4, 1.4, 0.5)), fill: true }
      ]
    }
  },
  {
    id: 'frame-pearls',
    name: 'שרשרת פנינים',
    group: 'lines',
    kind: 'frame',
    border: true,
    band: 8,
    size: 4.5,
    rules: [
      { at: 0.5, w: 1 },
      { at: 7.6, w: 0.5 }
    ],
    corner: {
      box: [8, 8],
      paths: [{ d: petals(4.1, 4.1, 8, 0.9, 2.7, 1.1) + circle(4.1, 4.1, 0.55), fill: true }]
    },
    edge: { box: [5, 8], paths: [{ d: circle(2.5, 4.1, 1.35), fill: true }] }
  },
  {
    id: 'frame-loop',
    name: 'קווים ולולאות',
    group: 'lines',
    kind: 'frame',
    border: true,
    band: 8,
    size: 5,
    inner: 8,
    lines: [
      { at: 1, w: 0.6 },
      { at: 3.4, w: 0.6 },
      { at: 5.8, w: 0.6 }
    ],
    corner: {
      box: [18, 18],
      paths: [
        // הקו החיצוני והפנימי מתחלפים, ושניהם נוגעים בטבעת שבפינה
        { d: diag('M18 1H15C10.8 1 11.4 5.8 7.4 5.8H3.4') + diag('M18 5.8H15C10.8 5.8 11.4 1 7.4 1H3.4'), w: 0.6 },
        { d: circle(3.4, 3.4, 2.4), w: 0.6 },
        { d: elbow(3.4, 18), w: 0.6 },
        { d: circle(8.8, 8.8, 0.9), fill: true }
      ]
    }
  }
]
