// © רושם
// @ts-check
// עיטורים של כותרת. כל עיטור הוא חלקים שמעוגנים לתיבה של הכותרת (flex.js), ולכן הוא נכון גם כשהיא נשברת לכמה שורות.
// המידות במאיות של גודל האות: 100 = הגודל של הכותרת
import { box, brush, circle, diamond, leaf, spiral } from '../strokes.js'

/** pad – המקום שהעיטור תופס: למעלה, בצדדים, למטה. least – הרוחב הקטן ביותר; share – ואותו כחלק מרוחב הטור.
 * המזהה הוא הערך ששמור במסמך (deco), ולא משתנה
 * @typedef {{ id: string, name: string, pad: [number, number, number], least?: number, share?: number,
 *   parts: import('../flex.js').Part[] }} HeadLook */
/** @typedef {import('../flex.js').Part} Part */
/** @typedef {import('../flex.js').At} At */

/** @param {string} d @param {import('../flex.js').Tone} [tone] */
const fill = (d, tone) => ({ d, fill: true, ...(tone ? { tone } : {}) })
/** קו לרוחב, מקצה לקצה @param {number} side כמה מהצדדים @param {At} y @param {number} w @param {any} [more] @returns {Part} */
const across = (side, [p, d], w, more = {}) => ({
  ...{
    from: [
      [0, side],
      [p, d - w / 2]
    ],
    to: [
      [100, -side],
      [p, d + w / 2]
    ]
  },
  ...more
})
/** קו לגובה @param {number} x @param {number} top @param {number} w @param {any} [more] @returns {Part} */
const upright = (x, top, w, more = {}) => ({
  ...{
    from: [
      [0, x - w / 2],
      [0, top]
    ],
    to: [
      [0, x + w / 2],
      [100, -top]
    ],
    both: 'x'
  },
  ...more
})

/** ענף עם עלים בזוגות, מ־0,0 שמאלה @param {number} len @param {number} lift כמה הקצה עולה */
function sprig(len, lift) {
  const y = t => -lift * t * t,
    stem = brush(
      [
        [0, 0],
        [-len * 0.4, y(0.4)],
        [-len * 0.75, y(0.75)],
        [-len, y(1)]
      ],
      5,
      4,
      1.5
    ),
    leaves = [0.2, 0.42, 0.62, 0.8].map((t, i) => {
      const size = 34 - i * 4,
        tilt = 180 + Math.atan2(2 * lift * t, len) * 57
      return [
        leaf(-len * t, y(t), tilt + 48, size, size * 0.42, 3),
        leaf(-len * t, y(t), tilt - 48, size, size * 0.42, -3)
      ]
    })
  return { stem, leaves, tip: leaf(-len, y(1), 180 + Math.atan2(2 * lift, len) * 57, 26, 11) }
}

const side = sprig(118, 10),
  over = sprig(150, -14)
/** קווים שהולכים ונעשים דקים משני צדי ציור שבאמצע @param {number} from @param {number} to @param {number} y */
const tails = (from, to, y) =>
  fill(
    brush(
      [
        [-from, y],
        [-(from + to) / 2, y],
        [-to, y]
      ],
      4.5,
      3.4,
      0.8
    ) +
      brush(
        [
          [from, y],
          [(from + to) / 2, y],
          [to, y]
        ],
        4.5,
        3.4,
        0.8
      )
  )

/** @type {HeadLook[]} */
export const HEAD_LOOKS = [
  {
    id: 'cartouche',
    name: 'לוח בפינות מעוגלות',
    pad: [44, 105, 44],
    parts: [
      {
        ...{ x: [0, 24], y: [0, 4], both: 'xy' },
        paths: [
          { d: 'M0 30A30 30 0 0 0 30 0', w: 5 },
          { d: 'M10 38A40 40 0 0 0 38 10', w: 1.8 },
          fill(circle(9, 9, 5), 'light')
        ]
      },
      across(53.5, [0, 4], 5, { both: 'y' }),
      across(61.5, [0, 14], 1.8, { both: 'y' }),
      // הקווים שבצדדים נקטעים באמצע, ליד העלים
      {
        from: [
          [0, 21.5],
          [0, 33.5]
        ],
        to: [
          [0, 26.5],
          [50, -17]
        ],
        both: 'xy'
      },
      {
        from: [
          [0, 33.1],
          [0, 41.5]
        ],
        to: [
          [0, 34.9],
          [50, 0]
        ],
        both: 'xy'
      },
      {
        ...{ x: [0, 0], y: [50, 0], both: 'x' },
        paths: [
          fill(diamond(24, 0, 7, 13)),
          fill(leaf(18, 0, 180, 18, 11)),
          fill(leaf(20, -5, 232, 20, 9, 2) + leaf(20, 5, 128, 20, 9, -2), 'light')
        ]
      }
    ]
  },
  {
    id: 'plaque',
    name: 'לוח בפינות מדורגות',
    pad: [40, 90, 40],
    parts: [
      {
        ...{ x: [0, 0], y: [0, 0], both: 'xy' },
        paths: [
          { d: 'M3 42V26H17V14H31V3H50', w: 6 },
          { d: 'M13 42V36H27V24H41V13H50', w: 1.8 },
          fill(box(0, 0, 13, 10))
        ]
      },
      across(49, [0, 3], 6, { both: 'y' }),
      across(49, [0, 13], 1.8, { both: 'y' }),
      upright(3, 41, 6),
      upright(13, 41, 1.8)
    ]
  },
  {
    id: 'panel',
    name: 'רקע עם מעוינים',
    pad: [34, 95, 34],
    parts: [
      {
        from: [
          [0, 14],
          [0, 0]
        ],
        to: [
          [100, -14],
          [100, 0]
        ],
        tone: 'tint'
      },
      across(14, [0, 2.5], 5, { both: 'y' }),
      across(24, [0, 10], 1.6, { both: 'y', tone: 'light' }),
      {
        ...{ x: [0, 16], y: [50, 0], both: 'x' },
        paths: [
          fill(diamond(0, 0, 16, 26) + diamond(0, 0, 10, 17)),
          fill(diamond(0, 0, 4, 7)),
          fill(diamond(27, 0, 5, 8))
        ]
      }
    ]
  },
  {
    id: 'corners',
    name: 'ארבע פינות עלים',
    pad: [42, 100, 42],
    parts: [
      {
        ...{ x: [0, 0], y: [0, 0], both: 'xy' },
        paths: [
          fill(
            brush(
              [
                [6, 62],
                [5, 34],
                [10, 12],
                [32, 5],
                [78, 6]
              ],
              1.2,
              6,
              1.2
            )
          ),
          fill(leaf(12, 12, 45, 34, 15)),
          fill(leaf(34, 6, 40, 24, 10, -2) + leaf(6, 34, 50, 24, 10, 2), 'light'),
          fill(leaf(52, 5, 32, 18, 7, -2) + leaf(5, 50, 58, 18, 7, 2)),
          fill(circle(86, 6, 3.4) + circle(6, 70, 3.4))
        ]
      }
    ]
  },
  {
    id: 'sprigs',
    name: 'ענפים בצדדים',
    pad: [6, 175, 6],
    parts: [
      {
        ...{ x: [0, 152], y: [50, 4], both: 'x' },
        paths: [
          fill(side.stem),
          fill(side.leaves.map(l => l[0]).join('') + side.tip),
          fill(side.leaves.map(l => l[1]).join(''), 'light'),
          fill(circle(6, 0, 5))
        ]
      }
    ]
  },
  {
    id: 'curls',
    name: 'סלסולים בצדדים',
    pad: [6, 192, 6],
    parts: [
      {
        ...{ x: [0, 160], y: [50, 0], both: 'x' },
        paths: [
          fill(brush([[4, 0], [-26, 9], [-58, 8], ...spiral(-88, -4, 25, 60, 1.35)], 1.5, 8, 2.5)),
          fill(brush([[-40, 10], [-64, 21], ...spiral(-128, 8, 17, 80, 1.1).slice(1)], 1.5, 6, 2)),
          fill(brush([[-14, 4], [-30, -8], ...spiral(-42, -15, 11, 40, -1)], 1.2, 4, 1.6)),
          fill(leaf(-56, 10, 118, 22, 9, -3) + leaf(-28, 8, 104, 17, 7, -3), 'light'),
          fill(diamond(12, 0, 6, 6))
        ]
      }
    ]
  },
  {
    id: 'rosettes',
    name: 'שושנות וקווים',
    pad: [6, 165, 6],
    parts: [
      {
        ...{ x: [0, 108], y: [50, 0], both: 'x' },
        paths: [
          fill(
            [0, 60, 120, 180, 240, 300]
              .map(a => leaf(6 * Math.cos(a / 57.3), 6 * Math.sin(a / 57.3), a, 21, 15))
              .join('')
          ),
          fill(circle(0, 0, 4.4), 'light'),
          fill(
            brush(
              [
                [-32, 0],
                [-66, 0],
                [-104, 0]
              ],
              5,
              3.6,
              0.8
            )
          ),
          fill(diamond(34, 0, 5, 5), 'light')
        ]
      }
    ]
  },
  {
    id: 'ribbon',
    name: 'סרט',
    pad: [24, 120, 42],
    parts: [
      {
        ...{ x: [0, 0], y: [0, 20], both: 'x', tall: 100, downTo: [100, 0] },
        paths: [fill('M0 0H78V100H0L24 50Z', 'light')]
      },
      { x: [0, 56], y: [100, 0], both: 'x', paths: [fill('M0 -20H22V0Z')] },
      {
        from: [
          [0, 56],
          [0, 0]
        ],
        to: [
          [100, -56],
          [100, -20]
        ],
        tone: 'tint'
      },
      across(56, [0, 2], 4),
      across(56, [100, -22], 4),
      across(56, [0, 9], 1.4),
      across(56, [100, -29], 1.4),
      {
        from: [
          [0, 56],
          [0, 0]
        ],
        to: [
          [0, 60],
          [100, -20]
        ],
        both: 'x'
      }
    ]
  },
  {
    id: 'crown',
    name: 'כתר מעל',
    pad: [78, 10, 6],
    least: 330,
    parts: [
      {
        x: [50, 0],
        y: [0, 0],
        paths: [
          fill(box(-27, 53, 54, 7)),
          {
            ...{ d: 'M-24 48L-33 21L-15 34L0 10L15 34L33 21L24 48Z', w: 4.5, round: true }
          },
          fill(circle(-33, 17, 5) + circle(0, 6, 5.6) + circle(33, 17, 5)),
          fill(circle(-13, 42, 3) + circle(0, 39, 3.6) + circle(13, 42, 3), 'light'),
          tails(42, 160, 56),
          fill(diamond(-38, 56, 4, 5) + diamond(38, 56, 4, 5), 'light')
        ]
      }
    ]
  },
  {
    id: 'book',
    name: 'ספר פתוח מעל',
    pad: [78, 10, 6],
    least: 330,
    parts: [
      {
        x: [50, 0],
        y: [0, 0],
        paths: [
          fill('M0 16C-14 4 -34 4 -48 9V50C-34 45 -14 46 0 57C14 46 34 45 48 50V9C34 4 14 4 0 16Z', 'tint'),
          {
            ...{
              d: 'M0 16C-14 4 -34 4 -48 9V50C-34 45 -14 46 0 57C14 46 34 45 48 50V9C34 4 14 4 0 16ZM0 16V56',
              w: 4,
              round: true
            }
          },
          {
            d: 'M-40 19C-30 16 -18 17 -9 23M-40 28C-30 25 -18 26 -9 32M-40 37C-30 34 -18 35 -9 41M40 19C30 16 18 17 9 23M40 28C30 25 18 26 9 32M40 37C30 34 18 35 9 41',
            w: 2.2,
            tone: 'light',
            round: true
          },
          tails(60, 165, 56)
        ]
      }
    ]
  },
  {
    id: 'garland',
    name: 'זר מעל',
    pad: [62, 10, 6],
    least: 390,
    parts: [
      {
        x: [50, 0],
        y: [0, 24],
        paths: [fill(circle(0, 2, 7)), fill(diamond(0, 20, 4, 7) + diamond(0, -14, 4, 7), 'light')]
      },
      {
        ...{ x: [50, -12], y: [0, 26], both: 'x' },
        paths: [
          fill(over.stem),
          fill(over.leaves.map(l => l[0]).join('') + over.tip),
          fill(over.leaves.map(l => l[1]).join(''), 'light')
        ]
      }
    ]
  },
  {
    id: 'leafrule',
    name: 'קו ועלים מתחת',
    pad: [0, 10, 52],
    least: 340,
    share: 0.5,
    parts: [
      {
        x: [50, 0],
        y: [100, -20],
        paths: [
          fill(diamond(0, 0, 6, 9)),
          fill(leaf(-9, 0, 180, 34, 13) + leaf(9, 0, 0, 34, 13)),
          fill(
            leaf(-10, -2, 222, 26, 10, 2) +
              leaf(-10, 2, 138, 26, 10, -2) +
              leaf(10, -2, 318, 26, 10, -2) +
              leaf(10, 2, 42, 26, 10, 2),
            'light'
          )
        ]
      },
      {
        from: [
          [0, 10],
          [100, -21.5]
        ],
        to: [
          [50, -52],
          [100, -18.5]
        ],
        both: 'x'
      },
      { x: [0, 8], y: [100, -20], both: 'x', paths: [fill(diamond(0, 0, 8, 4.5))] }
    ]
  },
  {
    id: 'rails',
    name: 'בין פסים ומעוין',
    pad: [40, 20, 40],
    least: 300,
    share: 0.6,
    parts: [
      {
        from: [
          [0, 0],
          [0, 8]
        ],
        to: [
          [50, -20],
          [0, 14]
        ],
        both: 'xy'
      },
      {
        from: [
          [0, 0],
          [0, 19]
        ],
        to: [
          [50, -14],
          [0, 20.8]
        ],
        both: 'xy'
      },
      { x: [50, 0], y: [0, 13], both: 'y', paths: [fill(diamond(0, 0, 12, 12) + diamond(0, 0, 5, 5))] }
    ]
  },
  {
    id: 'pillars',
    name: 'בין שני עמודים',
    pad: [48, 95, 30],
    parts: [
      across(0, [0, 4], 8),
      across(5, [0, 12.5], 2),
      {
        ...{ x: [0, 8], y: [0, 17], both: 'x' },
        paths: [fill(box(0, 0, 44, 5)), fill('M3 7H41C41 13 35 14 34 20H10C9 14 3 13 3 7Z'), fill(box(9, 22, 26, 3))]
      },
      {
        from: [
          [0, 19],
          [0, 42]
        ],
        to: [
          [0, 41],
          [100, -17]
        ],
        tone: 'tint',
        both: 'x'
      },
      {
        from: [
          [0, 18],
          [0, 42]
        ],
        to: [
          [0, 21],
          [100, -17]
        ],
        both: 'x'
      },
      {
        from: [
          [0, 26],
          [0, 46]
        ],
        to: [
          [0, 27.6],
          [100, -21]
        ],
        tone: 'light',
        both: 'x'
      },
      {
        from: [
          [0, 32.4],
          [0, 46]
        ],
        to: [
          [0, 34],
          [100, -21]
        ],
        tone: 'light',
        both: 'x'
      },
      {
        from: [
          [0, 39],
          [0, 42]
        ],
        to: [
          [0, 42],
          [100, -17]
        ],
        both: 'x'
      },
      {
        ...{ x: [0, 8], y: [100, -17], both: 'x' },
        paths: [fill(box(9, 0, 26, 3) + box(5, 4.5, 34, 4) + box(0, 10, 44, 7))]
      }
    ]
  }
]

const byId = new Map(HEAD_LOOKS.map(l => [l.id, l]))
/** @param {string | null | undefined} id */
export const headLook = id => byId.get(id || '') || null
