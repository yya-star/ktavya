// © רושם
// @ts-check
// צורות הכותרת הוותיקות, שעל המסך מצוירות ב־CSS (styles/03-editor.css, .deco-*), כציור ל־Word. המידות כמו שם
import { brush, circle, diamond, leaf } from '../strokes.js'

/** @typedef {import('../flex.js').Part} Part */
const fill = d => ({ d, fill: true })
/** ציור קטן בכל צד @param {number} x @param {string} d @returns {Part[]} */
const sides = (x, d) => [{ ...{ x: [0, x], y: [50, 0], both: 'x' }, paths: [fill(d)] }]
/** טבעת בפינות עגולות @param {number} at המרחק מהקצה @param {number} r @returns {Part[]} */
const ring = (at, r) => [
  { ...{ x: [0, at], y: [0, at], both: 'xy' }, paths: [{ d: `M0 ${r}A${r} ${r} 0 0 1 ${r} 0`, w: 4 }] },
  {
    from: [
      [0, at + r - 0.5],
      [0, at - 2]
    ],
    to: [
      [100, -at - r + 0.5],
      [0, at + 2]
    ],
    both: 'y'
  },
  {
    from: [
      [0, at - 2],
      [0, at + r - 0.5]
    ],
    to: [
      [0, at + 2],
      [100, -at - r + 0.5]
    ],
    both: 'x'
  }
]

/** share – הרוחב הקטן ביותר, כחלק מהטור
 * @type {Record<string, { pad: [number, number, number], share?: number, parts: Part[] }>} */
export const OLD_HEADS = {
  lines: {
    pad: [0, 350, 0],
    parts: [
      {
        from: [
          [0, 55],
          [50, -1.7]
        ],
        to: [
          [0, 295],
          [50, 1.7]
        ],
        both: 'x'
      }
    ]
  },
  ornament: {
    pad: [0, 125, 0],
    parts: sides(
      8,
      leaf(64, 2, 184, 58, 36, -6) +
        brush(
          [
            [62, 0],
            [76, 4],
            [84, 16],
            [76, 26]
          ],
          5,
          6,
          2
        ) +
        circle(74, 24, 4)
    )
  },
  diamonds: { pad: [0, 75, 0], parts: sides(26, diamond(0, 0, 18, 24)) },
  stars: { pad: [0, 85, 0], parts: sides(30, 'M0 -29C4 -8 8 -4 26 0C8 4 4 8 0 29C-4 8 -8 4 -26 0C-8 -4 -4 -8 0 -29Z') },
  scroll: { pad: [26, 134, 26], parts: [...ring(2, 88), ...ring(16, 75)] },
  arch: { pad: [35, 20, 0], share: 0.4, parts: [] }
}
