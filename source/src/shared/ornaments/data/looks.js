// © רושם
// @ts-check
// הציורים של צורות השער הוותיקות (look). על המסך הן מצוירות ב־CSS (04-pages.css), וכאן אותו ציור ל־Word.
// היחידה היא פיקסל של CSS

/** @type {import('../format.js').Ornament[]} */
export const LOOKS = [
  {
    id: 'look-frame',
    name: 'מסגרת קלאסית',
    group: 'looks',
    kind: 'frame',
    hidden: true,
    band: 11,
    size: 2.9,
    rules: [
      { at: 0.65, w: 1.3 },
      { at: 3.35, w: 1.3 },
      { at: 10.5, w: 1 }
    ]
  },
  {
    id: 'look-full',
    name: 'קווים למעלה ולמטה',
    group: 'looks',
    kind: 'frame',
    hidden: true,
    band: 3,
    size: 0.8,
    rules: [
      { at: 0.5, w: 1, sides: 'tb' },
      { at: 2.5, w: 1, sides: 'tb' }
    ]
  },
  {
    id: 'look-dedication',
    name: 'מסגרת הקדשה',
    group: 'looks',
    kind: 'frame',
    hidden: true,
    band: 7,
    size: 1.85,
    rules: [
      { at: 0.5, w: 1 },
      { at: 6.5, w: 1 }
    ]
  },
  {
    id: 'look-memorial',
    name: 'מסגרת לעילוי נשמת',
    group: 'looks',
    kind: 'frame',
    hidden: true,
    band: 9.5,
    size: 2.5,
    rules: [
      { at: 1.25, w: 2.5 },
      { at: 9, w: 1 }
    ]
  },
  {
    id: 'look-gate',
    name: 'שער גמרא',
    group: 'looks',
    kind: 'gate',
    hidden: true,
    box: [100, 140],
    stretch: { x: [0, 100], y: [0, 140] },
    open: [28, 50, 44, 70],
    paths: [
      {
        d:
          'M50 6L96 27H4ZM4 27H96V35H4ZM6 35H22V39H6ZM78 35H94V39H78ZM8 39H20V120H8ZM80 39H92V120H80Z' +
          'M6 120H22V124H6ZM78 120H94V124H78ZM8 124H92V128H8ZM4 128H96V135H4Z',
        w: 0.5
      },
      { d: 'M25 124V60A25 22 0 0 1 75 60V124', w: 0.4 },
      { d: 'M46.8 19A3.2 3.2 0 1 1 53.2 19A3.2 3.2 0 1 1 46.8 19Z', w: 0.3 },
      { d: 'M50 10L88 26H12ZM4 33H96', w: 0.25 },
      {
        d: 'M11 41V118M14 41V118M17 41V118M83 41V118M86 41V118M89 41V118M27 124V60A23 20 0 0 1 73 60V124',
        w: 0.2
      }
    ]
  }
]
