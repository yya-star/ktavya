// © רושם
// @ts-check
// פינות של צמחים וסלסולים
import { GRAPES, POMEGRANATE, VINE_LEAF } from '../../motifs.js'
import { brush, circle, circles, curl, diag, joined, leaf, placed } from '../../strokes.js'

/** סלסול לאורך הצד העליון; diag מוסיף את זה שלאורך הצד השמאלי */
const ARM = brush(joined('M7 7C12 3.4 21 2 27 4.4', curl(24.6, 8.8, 5, -61, 1.2)), 1, 2, 1.7, 1, 0.6)
const TENDRIL = brush(joined('M20 3.6C26 1.4 32 1.6 35.4 3.6', curl(34, 6, 2.8, -60, 1.1)), 0.4, 1, 0.8, 0.5)

/** @type {import('../../format.js').Piece[]} */
export const BOTANIC_CORNERS = [
  {
    id: 'corner-acanthus',
    name: 'סלסולי אקנתוס',
    group: 'botanic',
    kind: 'corner',
    border: true,
    box: [40, 40],
    size: 30,
    paths: [
      { d: diag(ARM), fill: true },
      { d: diag(TENDRIL), fill: true },
      { d: diag(circles([24.4, 8.8, 1.3], [33.9, 6, 0.8])), fill: true },
      { d: leaf(6.4, 6.4, 45, 13, 5.6), fill: true },
      { d: leaf(6.4, 6.4, 225, 6.4, 3.6), fill: true },
      { d: diag(leaf(12.6, 5, -34, 6, 2.4, 0.8) + leaf(28.6, 11.4, 48, 5.4, 2.2, -0.8)), fill: true },
      { d: diag(leaf(17, 12, 60, 5, 1.8, -0.6)), fill: true, tone: 'light' }
    ]
  },
  {
    id: 'corner-spray',
    name: 'ענפי עלים',
    group: 'botanic',
    kind: 'corner',
    border: true,
    box: [40, 40],
    size: 26,
    paths: [
      { d: diag('M4 4C14 3.4 24 4 34 7.4'), w: 0.7, round: true },
      {
        d: diag(
          leaf(34, 7.4, 20, 5.4, 2) +
            [
              [9.4, 3.8],
              [15.4, 3.9],
              [21.4, 4.5],
              [27.4, 5.6]
            ]
              .map(([x, y], i) => leaf(x, y, 44, 6.6 - i * 0.6, 2.2, -0.6))
              .join('')
        ),
        fill: true
      },
      {
        d: diag(
          [
            [12.4, 3.7],
            [18.4, 4.1],
            [24.4, 5]
          ]
            .map(([x, y]) => leaf(x, y, -24, 4.6, 1.5, 0.4))
            .join('')
        ),
        fill: true,
        tone: 'light'
      },
      { d: circle(4, 4, 1.5), fill: true }
    ]
  },
  {
    id: 'corner-grapes',
    name: 'אשכול ועלי גפן',
    group: 'botanic',
    kind: 'corner',
    border: true,
    box: [40, 40],
    size: 30,
    paths: [
      { d: diag('M9 9C14 4 20 2.4 25 4.4C29 6 33 5.6 37 3.4'), w: 0.8, round: true },
      { d: diag('M28 5.6C30 8 33.4 8.6 34.2 6.8C34.8 5.2 32.8 4.8 32.6 6.2'), w: 0.5, round: true },
      ...placed(VINE_LEAF, { x: 9, y: 9, deg: -45, k: 4.4 }),
      ...placed(GRAPES, { x: 9.6, y: 9.6, deg: -45, k: 2.6 }),
      ...placed(VINE_LEAF, { x: 20, y: 3.4, deg: 158, k: 3 }),
      ...placed(VINE_LEAF, { x: 3.4, y: 20, deg: 112, k: 3 }),
      { d: diag(leaf(36, 3.8, -28, 4, 1.7, 0.4)), fill: true }
    ]
  },
  {
    id: 'corner-pomegranate',
    name: 'רימון וענפים',
    group: 'botanic',
    kind: 'corner',
    border: true,
    box: [40, 40],
    size: 28,
    paths: [
      { d: diag('M13.4 8.6C19 4 27 3.4 36 4.6'), w: 0.7, round: true },
      ...placed(POMEGRANATE, { x: 9.6, y: 9.6, deg: -45, k: 5 }),
      {
        d: diag(
          leaf(35.4, 4.5, 8, 4.4, 1.7) +
            leaf(19, 5.4, 40, 6.6, 2.3, -0.8) +
            leaf(25, 4.2, 38, 5.8, 2, -0.7) +
            leaf(31, 4, 34, 4.8, 1.7, -0.5)
        ),
        fill: true
      },
      { d: diag(leaf(22, 4.6, -26, 4.6, 1.5, 0.4) + leaf(28, 4, -22, 4.2, 1.4, 0.4)), fill: true, tone: 'light' }
    ]
  },
  {
    id: 'corner-filigree',
    name: 'פיליגרן',
    group: 'botanic',
    kind: 'corner',
    border: true,
    box: [40, 40],
    size: 28,
    paths: [
      { d: 'M1.5 39V9C1.5 4.4 4.4 1.5 9 1.5H39', w: 0.7, round: true },
      {
        d: diag(
          joined('M5 5C7 3.6 10.4 3 14 3.8', curl(13.4, 7, 3.3, -79, 1.4)) +
            joined('M14 3.8C18 3 22 3.8 25 5.4', curl(23.6, 8, 3, -62, 1.4)) +
            joined('M25 5.4C28 3.8 31 3.8 33 4.8', curl(32, 6.6, 2.1, -61, 1.3))
        ),
        w: 0.5,
        round: true
      },
      {
        d:
          circles([5, 5, 1], [11.4, 11.4, 0.8], [13.8, 13.8, 0.5]) +
          diag(circles([18.8, 6.6, 0.6], [28, 6.4, 0.5], [37, 4.6, 0.6])),
        fill: true
      }
    ]
  },
  {
    id: 'corner-flourish',
    name: 'קולמוס',
    group: 'botanic',
    kind: 'corner',
    border: true,
    box: [40, 40],
    size: 28,
    paths: [
      {
        d: diag(
          brush(
            'M5.4 5.4C8 3.4 12 3 16 3.4C23 3.8 27 8 33 7.4C37 7 38.6 3.4 35.8 2.4C33.6 1.8 32.6 4.4 34.4 5',
            1.2,
            2.2,
            1.2,
            2,
            0.6,
            0.4
          )
        ),
        fill: true
      },
      { d: diag('M8 19C7 11 12 7.4 19 8C23 8.4 26 10.6 30 10.6'), w: 0.45, round: true },
      { d: leaf(9.6, 9.6, 45, 8, 2.6), fill: true },
      { d: circles([5.2, 5.2, 1.5], [20, 20, 0.8]), fill: true }
    ]
  }
]
