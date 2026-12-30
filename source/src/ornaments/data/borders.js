// @ts-check
// המסגרות של גבולות העמוד. מוצעות גם בדפי שער. המזהים שמורים במסמכים, ולכן לא משתנים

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
        { d: 'M1 10V6.4M10 1H6.4M1 6.6C1 3.4 3.4 1 6.6 1M2.4 7.4C2.6 5 5 2.6 7.4 2.4', w: 0.28 },
        {
          d: 'M1 6.6C2.6 6.9 3.4 8 2.9 8.8C2.4 9.4 1.6 8.8 2 8.2M6.6 1C6.9 2.6 8 3.4 8.8 2.9C9.4 2.4 8.8 1.6 8.2 2',
          w: 0.28
        },
        {
          d:
            'M2.2 2.2C.9 1.9 .7 .9 1.2 .6C1.9 .3 2.4 1.1 2.4 2C2.6 1.1 3.5 .7 3.9 1.3C4.2 2 3.3 2.5 2.5 2.4C3.4 2.7 3.7 3.6 3.1 3.9' +
            'C2.4 4.2 2 3.3 2.1 2.5C1.7 3.3 .7 3.5 .6 2.8C.5 2.1 1.4 1.9 2.2 2.2Z',
          fill: true
        },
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
        { d: 'M5 10Q4.4 5.6 10 5', w: 0.7 },
        { d: 'M6 6Q1.6 6.2 1.4 1.4Q6.2 1.6 6 6Z', fill: true }
      ]
    },
    edge: {
      box: [10, 10],
      paths: [
        { d: 'M0 5Q2.5 2.6 5 5T10 5', w: 0.7 },
        { d: 'M2.4 3.7Q1.6 .8 4.8 .6Q5 3.2 2.4 3.7ZM7.4 6.3Q6.6 9.2 9.8 9.4Q10 6.8 7.4 6.3Z', fill: true }
      ]
    }
  }
]
