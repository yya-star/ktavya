// © רושם
// @ts-check
// מסגרות גאומטריות: צמה, תחרה, מגיני דוד, חבל, קשתות
import { circle, circles, diag, leaf, petals, star } from '../../strokes.js'

/** @type {import('../../format.js').Frame[]} */
export const GEOMETRIC_FRAMES = [
  {
    id: 'frame-braid',
    name: 'צמה',
    group: 'geometric',
    kind: 'frame',
    border: true,
    band: 10,
    size: 6.5,
    rules: [
      { at: 0.3, w: 0.6 },
      { at: 9.7, w: 0.6 }
    ],
    corner: {
      box: [10, 10],
      paths: [
        { d: 'M10 5C7.8 1.7 4.6 1 2.8 2.8C1 4.6 1.7 7.8 5 10M10 5C7.6 8.6 8.6 7.6 5 10', w: 1.1 },
        { d: circle(5.2, 5.2, 1.1), fill: true }
      ]
    },
    edge: {
      box: [16, 10],
      paths: [
        { d: 'M0 5C2.7 1 5.3 1 8 5C10.7 9 13 9 16 5M0 5C2.7 9 5.3 9 8 5C10.7 1 13 1 16 5', w: 1.1 },
        { d: circles([4, 5, 0.95], [12, 5, 0.95]), fill: true }
      ]
    }
  },
  {
    id: 'frame-lace',
    name: 'תחרה',
    group: 'geometric',
    kind: 'frame',
    border: true,
    band: 13,
    size: 8,
    rules: [
      { at: 0.7, w: 1.4 },
      { at: 2.9, w: 0.5 }
    ],
    corner: {
      box: [10, 10],
      paths: [
        { d: 'M10 4C11 8 8 11 4 10', w: 0.6 },
        { d: leaf(4, 4, 45, 5.6, 2.2), fill: true },
        { d: diag(leaf(4.6, 3.9, 14, 4.4, 1.5)), fill: true },
        { d: circle(10.4, 10.4, 0.7), fill: true }
      ]
    },
    edge: {
      box: [10, 13],
      paths: [
        { d: 'M0 4C0 11 10 11 10 4', w: 0.6 },
        { d: leaf(5, 4, 90, 4, 1.7) + [58, 122].map(a => leaf(5, 4, a, 3.6, 1.2)).join(''), fill: true },
        { d: circle(5, 11.2, 0.8), fill: true },
        { d: circles([1.9, 10.1, 0.45], [8.1, 10.1, 0.45]), fill: true, tone: 'light' }
      ]
    }
  },
  {
    id: 'frame-stars',
    name: 'מגיני דוד',
    group: 'geometric',
    kind: 'frame',
    border: true,
    band: 12,
    size: 7.5,
    rules: [
      { at: 0.6, w: 1.2 },
      { at: 11.7, w: 0.5 }
    ],
    corner: {
      box: [12, 12],
      paths: [
        { d: star(6.1, 6.1, 3.7), w: 0.75 },
        { d: circle(6.1, 6.1, 0.85), fill: true }
      ]
    },
    edge: {
      box: [13, 12],
      paths: [
        { d: star(6.5, 6.1, 3.7), w: 0.75 },
        { d: circle(6.5, 6.1, 0.85), fill: true },
        { d: circles([0, 3.4, 0.65], [0, 8.8, 0.65]), fill: true, tone: 'light' }
      ]
    }
  },
  {
    id: 'frame-rope',
    name: 'חבל שזור',
    group: 'geometric',
    kind: 'frame',
    border: true,
    band: 8,
    size: 4.5,
    rules: [
      { at: 0.2, w: 0.4 },
      { at: 7.8, w: 0.4 }
    ],
    corner: {
      box: [8, 8],
      paths: [
        { d: circle(4, 4, 2.7), w: 1.1 },
        { d: circle(4, 4, 1.1), fill: true }
      ]
    },
    edge: {
      box: [4, 8],
      paths: [{ d: 'M-.4 6.9C-.9 4.4 1.6 1.4 4.4 1.1C4.9 3.6 2.4 6.6 -.4 6.9Z', fill: true }]
    }
  },
  {
    id: 'frame-arcs',
    name: 'קשתות שזורות',
    group: 'geometric',
    kind: 'frame',
    border: true,
    band: 13,
    size: 8,
    rules: [{ at: 0.6, w: 1.2 }],
    lines: [
      { at: 11.4, w: 0.6 },
      { at: 12.6, w: 0.3 }
    ],
    corner: {
      box: [13, 13],
      paths: [
        { d: 'M2.6 2.6H11.4V11.4H2.6ZM11.4 13V11.4H13', w: 0.6 },
        { d: 'M12.6 13V12.6H13', w: 0.3 },
        { d: petals(7, 7, 8, 0.9, 3.4, 1.35) + circle(7, 7, 0.6), fill: true }
      ]
    },
    edge: {
      box: [12, 13],
      paths: [
        {
          d: 'M0 11.4A6 8.2 0 0 1 12 11.4M0 3.2A6 8.2 0 0 1 6 11.4A6 8.2 0 0 1 12 3.2',
          w: 0.8
        },
        { d: circles([0, 6, 0.5], [6, 6, 0.5]), fill: true, tone: 'light' }
      ]
    }
  }
]
