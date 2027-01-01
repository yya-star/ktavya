// © רושם
// @ts-check
// מסגרות לדפי שער ולגבולות העמוד. לכל משפחה קובץ בתיקייה frames
import { BOTANIC_FRAMES } from './frames/botanic.js'
import { BUILD_FRAMES } from './frames/build.js'
import { GEOMETRIC_FRAMES } from './frames/geometric.js'
import { LINE_FRAMES } from './frames/lines.js'

/** @type {import('../format.js').Frame[]} */
export const FRAMES = [
  {
    id: 'laurel',
    name: 'זר עלים',
    group: 'botanic',
    kind: 'frame',
    border: true,
    band: 12,
    size: 9,
    corner: {
      box: [12, 12],
      paths: [
        { d: 'M.4 12V.4H12M11.6 12V11.6H12', w: 0.6 },
        { d: 'M2.6 6A3.4 3.4 0 1 1 9.4 6A3.4 3.4 0 1 1 2.6 6Z', w: 0.6 },
        { d: 'M4.5 6A1.5 1.5 0 1 1 7.5 6A1.5 1.5 0 1 1 4.5 6Z', fill: true }
      ]
    },
    edge: {
      box: [12, 12],
      paths: [
        { d: 'M0 6H12', w: 0.5 },
        {
          d: 'M.8 5.7C2.2 2.8 5.4 2 9 2.3C7.8 4.9 5 6 .8 5.7ZM.8 6.3C2.2 9.2 5.4 10 9 9.7C7.8 7.1 5 6 .8 6.3Z',
          fill: true
        },
        { d: 'M9.6 6A0.9 0.9 0 1 1 11.4 6A0.9 0.9 0 1 1 9.6 6Z', fill: true, tone: 'light' }
      ]
    },
    lines: [
      { at: 0.4, w: 0.6 },
      { at: 11.6, w: 0.6 }
    ]
  },
  {
    id: 'crown-rule',
    name: 'קווים וכתר',
    group: 'vessels',
    kind: 'frame',
    border: true,
    band: 8,
    size: 6,
    inner: 13,
    corner: {
      box: [18, 18],
      paths: [
        { d: 'M4 18V14C9.6 14 14 9.6 14 4H18', w: 1.4 },
        { d: 'M7 18V16.6C12.4 16 16 12.4 16.6 7H18', w: 0.5 },
        { d: 'M4.3 6A1.7 1.7 0 1 1 7.7 6A1.7 1.7 0 1 1 4.3 6Z', fill: true },
        { d: 'M2.8 6A3.2 3.2 0 1 1 9.2 6A3.2 3.2 0 1 1 2.8 6Z', w: 0.5, tone: 'light' }
      ]
    },
    middle: {
      box: [30, 14],
      on: 't',
      paths: [
        { d: 'M7 11.6H23V13H7Z', fill: true },
        { d: 'M7.4 10.4L5 4L10.4 7.4L15 2.4L19.6 7.4L25 4L22.6 10.4Z', w: 0.7, round: true },
        {
          d: 'M4.1 3A0.9 0.9 0 1 1 5.9 3A0.9 0.9 0 1 1 4.1 3ZM14.1 1.3A0.9 0.9 0 1 1 15.9 1.3A0.9 0.9 0 1 1 14.1 1.3ZM24.1 3A0.9 0.9 0 1 1 25.9 3A0.9 0.9 0 1 1 24.1 3Z',
          fill: true
        },
        {
          d: 'M10.4 9A0.6 0.6 0 1 1 11.6 9A0.6 0.6 0 1 1 10.4 9ZM14.3 8.6A0.7 0.7 0 1 1 15.7 8.6A0.7 0.7 0 1 1 14.3 8.6ZM18.4 9A0.6 0.6 0 1 1 19.6 9A0.6 0.6 0 1 1 18.4 9Z',
          fill: true,
          tone: 'light'
        }
      ]
    },
    lines: [
      { at: 4, w: 1.4 },
      { at: 7, w: 0.5 }
    ]
  },
  ...LINE_FRAMES,
  ...BOTANIC_FRAMES,
  ...GEOMETRIC_FRAMES,
  ...BUILD_FRAMES
]
