// @ts-check
// עיטורי סיום: מתחת לטקסט של השער או בסוף פרק

/** @type {import('../format.js').Piece[]} */
export const TAILPIECES = [
  {
    id: 'tail-spray',
    name: 'צרור עלים',
    group: 'botanic',
    kind: 'tailpiece',
    box: [80, 34],
    mirror: true,
    wide: 0.32,
    paths: [
      { d: 'M40 6C30 6 16 8 6 3', w: 0.9, round: true },
      {
        d: 'M36 6.6C31 13 24 14 18 11.4C22 5.6 30 3.6 36 6.6ZM20 6.8C15 11.6 9.6 11.4 5.4 8.4C9.6 4.6 15 4 20 6.8Z',
        fill: true
      },
      { d: 'M39 10C34 14 31 19 32.4 25C37 22 39.6 16.4 39 10Z', fill: true, tone: 'light' },
      { d: 'M40 11C43 18 43 26 40 32C37 26 37 18 40 11Z', fill: true, once: true },
      { d: 'M37.6 6A2.4 2.4 0 1 1 42.4 6A2.4 2.4 0 1 1 37.6 6Z', fill: true, once: true }
    ]
  },
  {
    id: 'tail-steps',
    name: 'משולש יורד',
    group: 'geometric',
    kind: 'tailpiece',
    box: [80, 36],
    mirror: true,
    wide: 0.28,
    paths: [
      { d: 'M4 3H76', w: 1.4, once: true },
      { d: 'M14 9H66M24 15H56', w: 0.8, once: true },
      { d: 'M40 19L46 26L40 33L34 26Z', w: 1, once: true },
      { d: 'M40 23L42.6 26L40 29L37.4 26Z', fill: true, once: true },
      {
        d: 'M7.8 9A1.2 1.2 0 1 1 10.2 9A1.2 1.2 0 1 1 7.8 9ZM17.8 15A1.2 1.2 0 1 1 20.2 15A1.2 1.2 0 1 1 17.8 15Z',
        fill: true,
        tone: 'light'
      }
    ]
  }
]
