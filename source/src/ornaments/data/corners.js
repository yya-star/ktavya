// @ts-check
// פינות: ציור אחד שחוזר, משוקף, בארבע הפינות. הציור הוא של הפינה השמאלית העליונה

/** @type {import('../format.js').Piece[]} */
export const CORNERS = [
  {
    id: 'corner-scroll',
    name: 'פינת סלסול',
    group: 'botanic',
    kind: 'corner',
    box: [40, 40],
    size: 26,
    paths: [
      { d: 'M2 38C2 16 16 2 38 2', w: 1.2, round: true },
      {
        d: 'M2 38C8 38 11 33 8 30C5.4 27.6 2.6 30.4 4.6 32.6M38 2C38 8 33 11 30 8C27.6 5.4 30.4 2.6 32.6 4.6',
        w: 0.9,
        round: true
      },
      { d: 'M12 12C7 11 3 7 2.4 2.4C7 3 11 7 12 12Z', fill: true },
      {
        d: 'M6.6 21.6C12 22 16 19 17 14C11.4 13.6 7.6 16.4 6.6 21.6ZM21.6 6.6C22 12 19 16 14 17C13.6 11.4 16.4 7.6 21.6 6.6Z',
        fill: true,
        tone: 'light'
      }
    ]
  },
  {
    id: 'corner-steps',
    name: 'פינה מדורגת',
    group: 'geometric',
    kind: 'corner',
    box: [40, 40],
    size: 22,
    paths: [
      { d: 'M2 38V2H38', w: 1.6 },
      { d: 'M6 38V24H14V14H24V6H38', w: 0.7 },
      { d: 'M6 6H11V11H6Z', fill: true }
    ]
  }
]
