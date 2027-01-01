// © רושם
// @ts-check
// מסגרות של צמחים: סלסולי עלים, גפן, רימונים, שיבולים, וחיתוך עץ
import { GRAPES, POMEGRANATE, VINE_LEAF } from '../../motifs.js'
import { brush, circle, circles, curl, diag, joined, leaf, moved, placed } from '../../strokes.js'

/** @typedef {import('../../format.js').Frame} Frame */
/** מעל הציר y=5 ומתחתיו */
const pairUp = d => d + moved(d, { y: 10, deg: 180, flip: true })
const WAVE = 'M0 6.5C4 2 8 2 12 6.5C16 11 20 11 24 6.5'

/** @type {Frame[]} */
export const BOTANIC_FRAMES = [
  {
    id: 'frame-scrolls',
    name: 'סלסולי עלים',
    group: 'botanic',
    kind: 'frame',
    border: true,
    band: 13,
    size: 9,
    rules: [
      { at: 0.5, w: 1 },
      { at: 12.6, w: 0.5 }
    ],
    corner: {
      box: [13, 13],
      paths: [
        { d: 'M13 6.5C10.6 9 9.4 6 7.6 7.6C6 9.4 9 10.6 6.5 13', w: 0.7 },
        { d: leaf(7.4, 7.4, 225, 6.4, 2.6), fill: true },
        { d: diag(leaf(9.4, 6.4, 205, 5.4, 1.8, 0.7)), fill: true },
        { d: leaf(8, 8, 45, 3.6, 1.9), fill: true }
      ]
    },
    edge: {
      box: [24, 13],
      paths: [
        { d: WAVE, w: 0.7 },
        {
          d:
            brush(joined('M11.5 6C11.6 7 11 8.4 9.6 9.6', curl(6.6, 7.4, 3.7, 36, 1.15)), 0.5, 1, 0.8, 0.5) +
            brush(joined('M23.5 7C23.6 6 23 4.6 21.6 3.4', curl(18.6, 5.6, 3.7, -36, -1.15)), 0.5, 1, 0.8, 0.5),
          fill: true
        },
        { d: circles([6.5, 7.4, 0.9], [18.5, 5.6, 0.9]), fill: true },
        {
          d:
            leaf(1.6, 5.2, -52, 3.6, 1.5, 0.5) +
            leaf(9.8, 4.4, -28, 4, 1.5, -0.4) +
            leaf(13.6, 7.8, 52, 3.6, 1.5, -0.5) +
            leaf(21.8, 8.6, 28, 4, 1.5, 0.4),
          fill: true
        }
      ]
    }
  },
  {
    id: 'frame-grapes',
    name: 'גפן ואשכולות',
    group: 'botanic',
    kind: 'frame',
    border: true,
    band: 14,
    size: 10,
    lines: [
      { at: 0.5, w: 1 },
      { at: 13.6, w: 0.5 }
    ],
    corner: {
      box: [14, 14],
      paths: [
        { d: 'M.5 14V.5H14', w: 1 },
        { d: 'M13.6 14V13.6H14', w: 0.5 },
        { d: diag('M14 7C11.4 9 10 8.8 8.6 8.6'), w: 0.75 },
        ...placed(VINE_LEAF, { x: 8.8, y: 8.8, deg: -45, k: 3.4 })
      ]
    },
    edge: {
      box: [30, 14],
      paths: [
        { d: 'M0 7C5 3.2 10 3.2 15 7C20 10.8 25 10.8 30 7', w: 0.75 },
        ...placed(GRAPES, { x: 7.5, y: 5, k: 1.45 }),
        ...placed(GRAPES, { x: 22.5, y: 9, deg: 180, k: 1.45 }),
        ...placed(VINE_LEAF, { x: 13.8, y: 6, deg: 28, k: 2 }),
        ...placed(VINE_LEAF, { x: 28.8, y: 8, deg: 152, k: 2 }),
        {
          d: 'M3 4.9C2.6 3.4 3.2 2.2 4.4 2.4C5.3 2.6 5.2 3.7 4.4 3.6M18 9.1C17.6 10.6 18.2 11.8 19.4 11.6C20 11.4 20.2 10 19.4 10.4',
          w: 0.4,
          round: true
        }
      ]
    }
  },
  {
    id: 'frame-pomegranates',
    name: 'רימונים',
    group: 'botanic',
    kind: 'frame',
    border: true,
    band: 13,
    size: 9,
    rules: [
      { at: 0.5, w: 1 },
      { at: 2.2, w: 0.35 },
      { at: 12.6, w: 0.5 }
    ],
    corner: {
      box: [15, 15],
      paths: [
        ...placed(POMEGRANATE, { x: 8.4, y: 8.4, deg: -45, k: 2.5 }),
        { d: diag(leaf(11, 7.4, -8, 4.6, 1.6, 0.6)), fill: true }
      ]
    },
    edge: {
      box: [22, 13],
      paths: [
        ...placed(POMEGRANATE, { x: 11, y: 8.4, k: 2.3 }),
        { d: 'M0 7.4H8.6M13.4 7.4H22', w: 0.55 },
        {
          d: [8, 4.6]
            .map(x => leaf(x, 7.4, 218, 4, 1.6, 0.4) + leaf(x, 7.4, 142, 4, 1.6, -0.4))
            .concat([14, 17.4].map(x => leaf(x, 7.4, -38, 4, 1.6, -0.4) + leaf(x, 7.4, 38, 4, 1.6, 0.4)))
            .join(''),
          fill: true
        }
      ]
    }
  },
  {
    id: 'frame-wheat',
    name: 'שיבולים',
    group: 'botanic',
    kind: 'frame',
    border: true,
    band: 10,
    size: 7,
    lines: [
      { at: 9.4, w: 0.5 },
      { at: 5, w: 0.5 }
    ],
    corner: {
      box: [14, 14],
      paths: [
        { d: 'M9.4 14V9.4H14.3M5 14.3C5 9 9 5 14 5', w: 0.5 },
        { d: leaf(6, 6, 225, 6.4, 2.4), fill: true },
        { d: diag(leaf(8, 4.9, 200, 5.4, 1.7, 0.5) + leaf(12, 4.6, 205, 4.6, 1.5, 0.4)), fill: true }
      ]
    },
    edge: {
      box: [18, 10],
      paths: [
        {
          d: [1.2, 3.9, 6.6].map(x => pairUp(leaf(x, 4.6, -30, 3.7, 1.5, 0.3))).join('') + leaf(9.6, 5, 0, 4.6, 1.7),
          fill: true
        },
        { d: 'M10.6 3.2C12.6 2.2 14.4 1.6 16.6 1.4M10.6 6.8C12.6 7.8 14.4 8.4 16.6 8.6', w: 0.3, round: true }
      ]
    }
  },
  {
    id: 'frame-woodcut',
    name: 'חיתוך עץ',
    group: 'botanic',
    kind: 'frame',
    border: true,
    band: 14,
    size: 9.5,
    inner: 15,
    rules: [{ at: 14.4, w: 0.4 }],
    corner: {
      box: [13, 13],
      paths: [
        {
          d:
            'M0 0H13.15V13H13V13.15H0Z' +
            circle(6.5, 6.5, 5.2) +
            circle(6.5, 6.5, 4.4) +
            [0, 1, 2, 3, 4, 5, 6, 7]
              .map(i =>
                leaf(6.5 + 1.2 * Math.cos((i * Math.PI) / 4), 6.5 + 1.2 * Math.sin((i * Math.PI) / 4), i * 45, 2.7, 1.5)
              )
              .join('') +
            circle(6.5, 6.5, 0.7),
          fill: true
        }
      ]
    },
    edge: {
      box: [24, 13],
      paths: [
        {
          // שטח שחור, והענף פתוח בו בלבן
          d:
            'M0 0H24V13H0Z' +
            brush('M0 6.5C4 2.6 8 2.6 12 6.5C16 10.4 20 10.4 24 6.5', 0.8, 0.8) +
            brush(joined('M10.4 6.5C10.4 8 10 9 9.2 9.8', curl(6.4, 8, 3.2, 40, 0.95, 0.25)), 0.4, 0.9, 0.7, 0.4) +
            brush(joined('M22.4 6.5C22.4 5 22 4 21.2 3.2', curl(18.4, 5, 3.2, -40, -0.95, 0.25)), 0.4, 0.9, 0.7, 0.4) +
            leaf(1.8, 3.8, -30, 4.2, 1.6, 0.4) +
            leaf(9.6, 3, -8, 4.4, 1.7, 0.6) +
            leaf(13.8, 9.2, 30, 4.2, 1.6, -0.4) +
            leaf(21.6, 10, 8, 2, 1.2, -0.3) +
            circles([13.6, 4.9, 0.6], [1.6, 8.6, 0.6], [2.6, 11, 0.6]),
          fill: true
        },
        { d: 'M0 .5H24', w: 0.6 }
      ]
    }
  }
]
