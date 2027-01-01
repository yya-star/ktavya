// © רושם
// @ts-check
// מסגרות לאות או למילת פתיחה (open – מקום האות)

/** @type {import('../format.js').Piece[]} */
export const INITIALS = [
  {
    id: 'initial-leaf',
    name: 'ריבוע ועלים',
    group: 'botanic',
    kind: 'initial',
    box: [100, 100],
    mirror: true,
    size: 22,
    open: [22, 20, 56, 60],
    paths: [
      { d: 'M4 4H96V96H4Z', w: 2, once: true },
      { d: 'M9 9H91V91H9Z', w: 0.8, once: true },
      {
        d: 'M12 12C24 12 32 18 33 28C22 28 13 23 12 12ZM12 88C24 88 32 82 33 72C22 72 13 77 12 88Z',
        fill: true,
        tone: 'light'
      },
      { d: 'M13 34C19 42 19 58 13 66', w: 1.2, tone: 'light', round: true }
    ]
  },
  {
    id: 'initial-steps',
    name: 'ריבוע מדורג',
    group: 'geometric',
    kind: 'initial',
    box: [100, 100],
    mirror: true,
    size: 22,
    open: [20, 20, 60, 60],
    paths: [
      { d: 'M16 4H84V16H96V84H84V96H16V84H4V16H16Z', w: 2, once: true },
      { d: 'M21 10H79V21H90V79H79V90H21V79H10V21H21Z', w: 0.8, once: true },
      { d: 'M5 5H12V12H5ZM5 88H12V95H5Z', fill: true }
    ]
  }
]
