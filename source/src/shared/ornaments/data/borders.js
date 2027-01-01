// © רושם
// @ts-check
// המסגרות של גבולות העמוד. מוצעות גם בדפי שער. המזהים שמורים במסמכים, ולכן לא משתנים
import { circle, petals } from '../strokes.js'

/** @type {import('../format.js').Frame[]} */
export const BORDERS = [
  {
    id: 'corners',
    name: 'פינות מרובעות',
    group: 'lines',
    kind: 'frame',
    border: true,
    band: 10 / 2.4,
    size: 5,
    inner: 3,
    corner: {
      box: [10, 10],
      paths: [
        { d: 'M.4 10V.4H10M2.2 10V6.6H6.6V2.2H10', w: 0.4 },
        { d: 'M2.2 2.2H5V5H2.2Z', w: 0.4 },
        { d: 'M3.1 3.1H4.1V4.1H3.1Z', fill: true }
      ]
    },
    lines: [
      { at: 0.4, w: 0.4 },
      { at: 2.2, w: 0.4 }
    ]
  },
  {
    id: 'flowers',
    name: 'פינות פרחוניות',
    group: 'botanic',
    kind: 'frame',
    border: true,
    band: 10 / 3.4,
    size: 5,
    inner: 2,
    corner: {
      box: [10, 10],
      paths: [
        {
          d: 'M1 10V6.6C1 5.64 1.22 4.75 1.6 3.98M10 1H6.6C5.64 1 4.75 1.22 3.98 1.6M2.21 7.06C2.5 4.9 4.9 2.5 7.06 2.21',
          w: 0.28
        },
        {
          d: 'M1 6.6C2.6 6.9 3.4 8 2.9 8.8C2.4 9.4 1.6 8.8 2 8.2M6.6 1C6.9 2.6 8 3.4 8.8 2.9C9.4 2.4 8.8 1.6 8.2 2',
          w: 0.28
        },
        // שישה עלי כותרת: בארבעה הפרח נראה מרחוק כמו צלב
        { d: petals(2.2, 2.2, 6, 0.45, 1.9, 0.85, 45) + circle(2.2, 2.2, 0.35), fill: true },
        { d: 'M4.2 4.2C4 5.8 5 6.6 6.4 6.4C6.6 5 5.8 4 4.2 4.2Z', fill: true }
      ]
    },
    lines: [{ at: 1, w: 0.28 }]
  },
  {
    id: 'diamonds',
    name: 'שרשרת מעוינים',
    group: 'geometric',
    kind: 'frame',
    border: true,
    band: 10,
    size: 5,
    corner: {
      box: [10, 10],
      paths: [
        { d: 'M.4 10V.4H10M9.6 10V9.6H10', w: 0.5 },
        { d: 'M5 2.4L7.6 5L5 7.6L2.4 5Z', w: 0.9 }
      ]
    },
    edge: {
      box: [10, 10],
      paths: [
        { d: 'M5 1.6L8.6 5L5 8.4L1.4 5Z', fill: true },
        { d: 'M0 .4H10M0 9.6H10', w: 0.5 }
      ]
    }
  },
  {
    id: 'meander',
    name: 'מאיינדר',
    group: 'geometric',
    kind: 'frame',
    border: true,
    band: 10,
    size: 5,
    corner: {
      box: [10, 10],
      paths: [
        { d: 'M.5 10V.5H10', w: 1 },
        { d: 'M9.2 10V9.2H10', w: 1 },
        { d: 'M3.6 3.6H6.4V6.4H3.6Z', fill: true }
      ]
    },
    edge: { box: [10, 10], paths: [{ d: 'M0 9.2H8.2V2.8H3.4V6H5.6M0 .5H10M8.2 9.2H10', w: 1 }] }
  },
  {
    id: 'vine',
    name: 'שרשרת עלים',
    group: 'botanic',
    kind: 'frame',
    border: true,
    band: 10,
    size: 6,
    corner: {
      box: [10, 10],
      paths: [
        { d: 'M5 10C5 7 7 5 10 5', w: 0.7 },
        { d: 'M6 6Q1.6 6.2 1.4 1.4Q6.2 1.6 6 6Z', fill: true }
      ]
    },
    edge: {
      box: [10, 10],
      paths: [
        { d: 'M0 5C1.3 5 1.6 3.6 2.8 3.6C4.3 3.6 5.7 6.4 7.2 6.4C8.4 6.4 8.7 5 10 5', w: 0.7 },
        { d: 'M2.4 3.7Q1.6 .8 4.8 .6Q5 3.2 2.4 3.7ZM7.4 6.3Q6.6 9.2 9.8 9.4Q10 6.8 7.4 6.3Z', fill: true }
      ]
    }
  }
]
