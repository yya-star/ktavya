// © רושם
// @ts-check
// מסגרות של בניין וכלי קודש: אבני גזית, עמודים, כתר ומנורה
import { CROWN, MENORAH, ROSETTE } from '../../motifs.js'
import { box, brush, circle, circles, curl, diag, joined, leaf, pair, placed } from '../../strokes.js'

const SCROLL = brush(joined('M9 9C12 7.4 17 7 21 9.4', curl(18.6, 12.6, 4, -53, 1.05)), 0.8, 1.5, 1, 0.5)

/** @type {import('../../format.js').Frame[]} */
export const BUILD_FRAMES = [
  {
    id: 'frame-stones',
    name: 'אבני גזית',
    group: 'build',
    kind: 'frame',
    border: true,
    band: 12,
    size: 8,
    rules: [
      { at: 0.5, w: 1 },
      { at: 11.7, w: 0.6 }
    ],
    corner: {
      box: [18, 12],
      paths: [
        { d: box(1.9, 1.9, 8.8, 8.8), w: 0.5 },
        ...placed(ROSETTE, { x: 6.3, y: 6.3, k: 3 }),
        { d: 'M11.7 0V11.7', w: 0.5 },
        { d: box(13, 1.9, 3.8, 8.8), w: 0.35, tone: 'light' }
      ]
    },
    edge: {
      box: [24, 12],
      paths: [
        { d: 'M0 .5V11.7M16 .5V11.7M24 .5V11.7', w: 0.5 },
        { d: box(1.3, 1.9, 13.4, 8.8) + box(17.3, 1.9, 5.4, 8.8), w: 0.35, tone: 'light' }
      ]
    }
  },
  {
    id: 'frame-columns',
    name: 'עמודים וכרכוב',
    group: 'build',
    kind: 'frame',
    band: 14,
    size: 11,
    lines: [
      { at: 0.6, w: 1.2, sides: 'tb' },
      { at: 3, w: 0.5, sides: 'tb' },
      { at: 11, w: 0.5, sides: 'tb' },
      { at: 13.4, w: 1, sides: 'tb' },
      { at: 2.6, w: 0.8, sides: 'lr' },
      { at: 4.8, w: 0.35, sides: 'lr' },
      { at: 9.2, w: 0.35, sides: 'lr' },
      { at: 11.4, w: 0.8, sides: 'lr' }
    ],
    corner: {
      box: [16, 22],
      paths: [
        { d: 'M16 .6H.6V13.9', w: 1.2 },
        { d: 'M0 13.4H16', w: 1 },
        { d: 'M16 3H3V11H16', w: 0.5 },
        ...placed(ROSETTE, { x: 7, y: 7, k: 2.9 }),
        { d: 'M.6 14.6H13.4V16.2H.6ZM2 20.6H12V22H2Z', fill: true },
        { d: 'M1.4 16.2C1.4 18.6 2.4 19.6 2.6 20.6H11.4C11.6 19.6 12.6 18.6 12.6 16.2', w: 0.5 },
        { d: [4, 7, 10].map(x => leaf(x, 20.4, -90, 3.6, 1.8)).join(''), fill: true }
      ]
    },
    edge: {
      box: [8, 14],
      paths: [
        { d: 'M1 11V7.2A3 3 0 0 1 7 7.2V11', w: 0.55 },
        { d: leaf(4, 10.6, -90, 4.4, 1.9), fill: true }
      ]
    },
    side: { box: [14, 12], paths: [{ d: leaf(7, 11, -90, 10, 0.8), fill: true, tone: 'light' }] }
  },
  {
    id: 'frame-crown',
    name: 'כתר וסלסולים',
    group: 'vessels',
    kind: 'frame',
    border: true,
    band: 9,
    size: 6.5,
    inner: 12,
    rules: [{ at: 0.7, w: 1.4 }],
    lines: [{ at: 3.4, w: 0.5 }],
    corner: {
      box: [30, 30],
      paths: [
        { d: 'M3.4 30V3.4H30', w: 0.5 },
        { d: diag(SCROLL), fill: true },
        { d: diag(circle(18.5, 12.6, 1)), fill: true },
        { d: leaf(8.4, 8.4, 45, 8.4, 4), fill: true },
        {
          d: diag(
            leaf(22.4, 8.4, 2, 7.4, 2.4, -1.2) + leaf(13.4, 7.4, -30, 4, 1.8, 0.6) + leaf(22, 13.6, 40, 4, 1.8, -0.6)
          ),
          fill: true
        },
        { d: circles([5.8, 5.8, 1.1], [16.8, 16.8, 0.8]), fill: true, tone: 'light' }
      ]
    },
    middle: {
      box: [32, 20],
      on: 't',
      paths: [
        ...placed(CROWN, { x: 16, y: 16.6, k: 6 }),
        {
          d: pair(
            brush('M0 3.4C4 3.4 6 5 6.6 8.6C7 11.4 5 13 3.6 11.8C2.6 10.8 3.4 9.4 4.6 9.8', 0.5, 0.9, 1.4, 0.8, 0.5),
            16
          ),
          fill: true
        },
        { d: pair(leaf(2.4, 4.4, 76, 4, 1.6, 0.6), 16), fill: true, tone: 'light' }
      ]
    }
  },
  {
    id: 'frame-menorah',
    name: 'מנורה וענפי זית',
    group: 'vessels',
    kind: 'frame',
    band: 8,
    size: 6,
    inner: 10,
    rules: [{ at: 0.6, w: 1.2 }],
    lines: [
      { at: 3.2, w: 0.45 },
      { at: 5, w: 0.45, tone: 'light' }
    ],
    corner: {
      box: [25, 25],
      paths: [
        { d: 'M3.2 25V3.2H25', w: 0.45 },
        { d: 'M5 25V5H25', w: 0.45, tone: 'light' },
        { d: diag('M8 8C12 7.6 16 8 20 9.8'), w: 0.6, round: true },
        {
          d: diag(
            leaf(20, 9.8, 22, 4.4, 1.8) +
              [
                [11.4, 7.8],
                [15, 8],
                [17.6, 8.8]
              ]
                .map(([x, y]) => leaf(x, y, -28, 4.6, 1.6, 0.4) + leaf(x, y, 46, 4.8, 1.7, -0.4))
                .join('')
          ),
          fill: true
        },
        { d: diag(circles([17.6, 11, 0.9], [14, 10.4, 0.9])) + circle(8, 8, 1.2), fill: true }
      ]
    },
    middle: {
      box: [36, 24],
      on: 't',
      paths: [
        ...placed(MENORAH, { x: 18, y: 23.6, k: 8 }),
        { d: pair('M0 3.2H2.4C5.2 3.2 6.6 4.6 7 7', 18), w: 0.45 },
        { d: pair(leaf(7, 6.8, 80, 5.6, 2, -0.5) + leaf(6.4, 5.4, 128, 4.4, 1.6, 0.4), 18), fill: true },
        { d: pair('M0 5H1.4C3 5 3.6 5.6 4 6.8', 18), w: 0.45, tone: 'light' }
      ]
    }
  }
]
