// @ts-check
// גדלי הנייר: הרשימה של Word, ומידות נפוצות של ספרים. השמות נשמרים בחיבור (layout.page.size)
/** @type {[string, [string, [number, number]][]][]} */
export const PAPER_GROUPS = [
  [
    'נייר',
    [
      ['A3', [297, 420]],
      ['A4', [210, 297]],
      ['A5', [148, 210]],
      ['A6', [105, 148]],
      ['B4', [250, 353]],
      ['B5', [176, 250]],
      ['Letter', [216, 279]],
      ['Legal', [216, 356]],
      ['Executive', [184, 267]],
      ['Tabloid', [279, 432]]
    ]
  ],
  [
    'ספרים',
    [
      ['ספר 17×24', [170, 240]],
      ['ספר 16×23.5', [160, 235]],
      ['ספר 15×22', [150, 220]],
      ['ספר 14×21', [140, 210]],
      ['ספר 12×17', [120, 170]],
      ['ספר 21×28', [210, 280]]
    ]
  ],
  [
    'מעטפות',
    [
      ['מעטפה DL', [220, 110]],
      ['מעטפה C5', [229, 162]],
      ['מעטפה C6', [162, 114]],
      ['מעטפה 10', [241, 105]]
    ]
  ]
]
/** @type {Record<string, [number, number]>} */
export const PAGE_SIZES = Object.fromEntries(PAPER_GROUPS.flatMap(([, list]) => list))

/** שם הנייר של מידות, גם כשהדף לרוחב; '' כשאינו ברשימה @param {number} w @param {number} h */
export const paperName = (w, h) =>
  Object.entries(PAGE_SIZES).find(
    ([, [a, b]]) => (Math.abs(a - w) < 0.6 && Math.abs(b - h) < 0.6) || (Math.abs(a - h) < 0.6 && Math.abs(b - w) < 0.6)
  )?.[0] || ''
/** השם שנשמר בחיבור @param {number} w @param {number} h */
export const sizeName = (w, h) => (PAGE_SIZES[paperName(w, h)]?.[0] === w ? paperName(w, h) : w + '×' + h + ' מ״מ')
/** @param {number} w @param {number} h */
export const sizeText = (w, h) => `\u2066${w}×${h}\u2069 מ״מ`
/** הגדלים הרגילים, למקום שמציג כפתור לכל אחד */
export const COMMON_SIZES = ['A4', 'A5', 'B5', 'Letter', 'ספר 17×24']
