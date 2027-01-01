// © רושם
// @ts-check
// מסגרות לאות פתיחה גדולה. החלקים מעוגנים לתיבה של האות (flex.js), שהרוחב שלה משתנה: יו״ד צרה ושי״ן רחבה.
// המידות במאיות של גודל האות בפסקה, לאות בגובה שלוש שורות
import { box, brush, circle, diamond, leaf, spiral } from '../strokes.js'

/** side – הרווח שבין האות למסגרת. white – אות לבנה על רקע מלא. המזהה נשמר במסמך (capLook), ולא משתנה
 * @typedef {{ id: string, name: string, side: number, white?: boolean, parts: import('../flex.js').Part[] }} CapLook */
/** @typedef {import('../flex.js').Part} Part */

const fill = (d, tone) => ({ d, fill: true, ...(tone ? { tone } : {}) })
/** מסגרת מלבנית @param {number} at כמה מהקצה @param {number} w @param {any} [tone] @returns {Part[]} */
const outline = (at, w, tone = 'main') => [
  {
    from: [
      [0, at],
      [0, at]
    ],
    to: [
      [100, -at],
      [0, at + w]
    ],
    tone,
    both: 'y'
  },
  {
    from: [
      [0, at],
      [0, at]
    ],
    to: [
      [0, at + w],
      [100, -at]
    ],
    tone,
    both: 'x'
  }
]
/** @param {number} at @param {any} tone @returns {Part} */
const ground = (at, tone) => ({
  from: [
    [0, at],
    [0, at]
  ],
  to: [
    [100, -at],
    [100, -at]
  ],
  tone
})

/** @type {CapLook[]} */
export const CAP_LOOKS = [
  { id: 'box', name: 'מסגרת כפולה', side: 52, parts: [...outline(0, 9), ...outline(17, 3)] },
  {
    id: 'solid',
    name: 'אות לבנה על רקע מלא',
    side: 48,
    white: true,
    parts: [
      ground(0, 'main'),
      ...outline(12, 3, 'light'),
      {
        ...{ x: [0, 13.5], y: [0, 13.5], both: 'xy' },
        paths: [fill(diamond(0, 0, 9, 9)), fill(diamond(0, 0, 6, 6), 'light')]
      }
    ]
  },
  {
    id: 'leaves',
    name: 'עלים בפינות',
    side: 62,
    parts: [
      ground(0, 'tint'),
      ...outline(0, 6),
      {
        ...{ x: [0, 14], y: [0, 14], both: 'xy' },
        paths: [
          fill(leaf(0, 0, 45, 52, 22)),
          fill(leaf(3, 0, 12, 46, 15, 6) + leaf(0, 3, 78, 46, 15, -6), 'light'),
          fill(circle(56, 6, 4) + circle(6, 56, 4))
        ]
      }
    ]
  },
  {
    id: 'steps',
    name: 'פינות מדורגות',
    side: 60,
    parts: [
      {
        ...{ x: [0, 0], y: [0, 0], both: 'xy' },
        paths: [
          { d: 'M4 62V40H22V22H40V4H62', w: 8 },
          { d: 'M17 62V53H35V35H53V17H62', w: 2.6 },
          fill(box(0, 0, 16, 16))
        ]
      },
      {
        from: [
          [0, 61],
          [0, 0]
        ],
        to: [
          [100, -61],
          [0, 8]
        ],
        both: 'y'
      },
      {
        from: [
          [0, 61],
          [0, 15.7]
        ],
        to: [
          [100, -61],
          [0, 18.3]
        ],
        both: 'y'
      },
      {
        from: [
          [0, 0],
          [0, 61]
        ],
        to: [
          [0, 8],
          [100, -61]
        ],
        both: 'x'
      },
      {
        from: [
          [0, 15.7],
          [0, 61]
        ],
        to: [
          [0, 18.3],
          [100, -61]
        ],
        both: 'x'
      }
    ]
  },
  {
    id: 'vine',
    name: 'רקע סלסולים',
    side: 58,
    parts: [
      ground(0, 'tint'),
      {
        ...{ x: [0, 0], y: [0, 0], both: 'xy' },
        paths: [
          fill(brush([[14, 170], [18, 120], [34, 88], ...spiral(48, 48, 32, 110, 1.2)], 1.5, 9, 3), 'light'),
          fill(
            leaf(18, 118, 20, 36, 15, 4) +
              leaf(28, 94, 250, 34, 13, 3) +
              leaf(74, 66, 40, 30, 12, -3) +
              leaf(70, 26, 330, 26, 11, 3),
            'light'
          )
        ]
      },
      ...outline(0, 5)
    ]
  },
  {
    id: 'flourish',
    name: 'פינות מסולסלות',
    side: 50,
    parts: [
      {
        ...{ x: [0, 0], y: [0, 0], both: 'xy' },
        paths: [
          fill(
            brush(
              [
                [4, 96],
                [4, 60],
                [8, 24],
                [24, 8],
                [60, 4],
                [84, 4]
              ],
              1.5,
              9,
              1.5
            )
          ),
          fill(brush([[6, 40], ...spiral(32, 32, 14, 160, 1)], 2, 6, 2.5), 'light'),
          fill(diamond(10, 10, 9, 9))
        ]
      }
    ]
  },
  {
    id: 'rules',
    name: 'בין שני פסים',
    side: 26,
    parts: [
      {
        from: [
          [0, 0],
          [0, 0]
        ],
        to: [
          [100, 0],
          [0, 12]
        ],
        both: 'y'
      },
      {
        from: [
          [0, 0],
          [0, 19]
        ],
        to: [
          [100, 0],
          [0, 22]
        ],
        both: 'y'
      },
      { x: [50, 0], y: [0, 20], both: 'y', paths: [fill(diamond(0, 0, 13, 9))] }
    ]
  },
  {
    id: 'beads',
    name: 'מסגרת ופנינים',
    side: 56,
    parts: [
      ...outline(0, 4),
      ...outline(24, 4),
      { ...{ x: [0, 14], y: [0, 14], both: 'xy' }, paths: [fill(circle(0, 0, 10) + circle(0, 0, 4.4))] },
      {
        ...{ x: [50, 0], y: [0, 14], both: 'y' },
        paths: [fill(diamond(0, 0, 14, 6)), fill(circle(-22, 0, 3.4) + circle(22, 0, 3.4))]
      },
      {
        ...{ x: [0, 14], y: [50, 0], both: 'x' },
        paths: [
          fill(diamond(0, 0, 6, 14)),
          fill(circle(0, -22, 3.4) + circle(0, 22, 3.4) + circle(0, -40, 3.4) + circle(0, 40, 3.4))
        ]
      }
    ]
  }
]

const byId = new Map(CAP_LOOKS.map(l => [l.id, l]))
/** @param {string | null | undefined} id */
export const capLook = id => byId.get(id || '') || null
