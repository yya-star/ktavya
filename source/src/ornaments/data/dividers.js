// @ts-check
// מפרידים בין קטעים. ציור שמשתקף (mirror) מצויר רק בחציו השמאלי, ו־stretch מאריך בו את הקווים משני הצדדים

/** @type {import('../format.js').Piece[]} */
export const DIVIDERS = [
  {
    id: 'divider-leaf',
    name: 'ענף וקווים',
    group: 'botanic',
    kind: 'divider',
    box: [80, 12],
    mirror: true,
    stretch: { x: [2, 14] },
    size: 60,
    wide: 0.6,
    paths: [
      { d: 'M1 6H37', w: 0.6, round: true },
      {
        d: 'M36 5.6C33 1.6 28 1 23.6 2.6C27 6 32 7 36 5.6ZM36 6.4C33 10.4 28 11 23.6 9.4C27 6 32 5 36 6.4Z',
        fill: true
      },
      {
        d: 'M23 5.7C21 3.6 18.4 3.2 16 4C18 5.8 20.6 6.4 23 5.7ZM23 6.3C21 8.4 18.4 8.8 16 8C18 6.2 20.6 5.6 23 6.3Z',
        fill: true,
        tone: 'light'
      },
      { d: 'M38 6A2 2 0 1 1 42 6A2 2 0 1 1 38 6Z', fill: true, once: true }
    ]
  },
  {
    id: 'divider-diamonds',
    name: 'מעוינים וקו כפול',
    group: 'geometric',
    kind: 'divider',
    box: [80, 10],
    mirror: true,
    stretch: { x: [2, 20] },
    size: 60,
    wide: 0.6,
    paths: [
      { d: 'M1 4H29M1 6H29', w: 0.5 },
      { d: 'M30.5 5L33 2.8L35.5 5L33 7.2Z', fill: true, tone: 'light' },
      { d: 'M40 .6L45 5L40 9.4L35 5ZM40 3L42.3 5L40 7L37.7 5Z', fill: true, once: true }
    ]
  }
]
