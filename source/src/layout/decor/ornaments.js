// @ts-check
// המסגרות המעוטרות של גבולות העמוד, כנתיבי SVG. שרשרת – יחידה שחוזרת לאורך כל צד; פינות – ציור אחד בכל פינה,
// וביניהן קו. היחידות מצוירות בריבוע 10×10: ציר x לאורך הצד, ו־y מהקצה החיצוני של הדף פנימה

/** @typedef {{ d: string, fill?: boolean, w?: number }} Stroke */

/** @type {Record<string, { tile: Stroke[], corner: Stroke[] }>} */
const CHAINS = {
  diamonds: {
    tile: [
      { d: 'M5 1.6L8.6 5L5 8.4L1.4 5Z', fill: true },
      { d: 'M0 .4H10M0 9.6H10', w: 0.5 }
    ],
    corner: [
      { d: 'M.4 10V.4H10M9.6 10V9.6H10', w: 0.5 },
      { d: 'M5 2.4L7.6 5L5 7.6L2.4 5Z', w: 0.9 }
    ]
  },
  meander: {
    tile: [{ d: 'M0 9.2H8.2V2.8H3.4V6H5.6M0 .5H10M8.2 9.2H10', w: 1 }],
    corner: [
      { d: 'M.5 10V.5H10', w: 1 },
      { d: 'M9.2 10V9.2H10', w: 1 },
      { d: 'M3.6 3.6H6.4V6.4H3.6Z', fill: true }
    ]
  },
  vine: {
    tile: [
      { d: 'M0 5Q2.5 2.6 5 5T10 5', w: 0.7 },
      { d: 'M2.4 3.7Q1.6 .8 4.8 .6Q5 3.2 2.4 3.7ZM7.4 6.3Q6.6 9.2 9.8 9.4Q10 6.8 7.4 6.3Z', fill: true }
    ],
    corner: [
      { d: 'M5 10Q4.4 5.6 10 5', w: 0.7 },
      { d: 'M6 6Q1.6 6.2 1.4 1.4Q6.2 1.6 6 6Z', fill: true }
    ]
  }
}
/** פינות: ציור בריבוע 10×10 שהפינה החיצונית שלו ב־0,0, והקו שמחבר בין הפינות במרחק line מהקצה */
/** @type {Record<string, { corner: Stroke[], lines: [number, number][], size: number }>} */
const CORNERS = {
  corners: {
    size: 2.4,
    corner: [
      { d: 'M.4 10V.4H10M2.2 10V6.6H6.6V2.2H10', w: 0.4 },
      { d: 'M2.2 2.2H5V5H2.2Z', w: 0.4 },
      { d: 'M3.1 3.1H4.1V4.1H3.1Z', fill: true }
    ],
    lines: [
      [0.4, 0.4],
      [2.2, 0.4]
    ]
  },
  flowers: {
    size: 3.4,
    corner: [
      { d: 'M1 10V6.4M10 1H6.4M1 6.6C1 3.4 3.4 1 6.6 1M2.4 7.4C2.6 5 5 2.6 7.4 2.4', w: 0.28 },
      {
        d: 'M1 6.6C2.6 6.9 3.4 8 2.9 8.8C2.4 9.4 1.6 8.8 2 8.2M6.6 1C6.9 2.6 8 3.4 8.8 2.9C9.4 2.4 8.8 1.6 8.2 2',
        w: 0.28
      },
      {
        d:
          'M2.2 2.2C.9 1.9.7.9 1.2.6C1.9.3 2.4 1.1 2.4 2C2.6 1.1 3.5.7 3.9 1.3C4.2 2 3.3 2.5 2.5 2.4C3.4 2.7 3.7 3.6 3.1 3.9' +
          'C2.4 4.2 2 3.3 2.1 2.5C1.7 3.3.7 3.5.6 2.8C.5 2.1 1.4 1.9 2.2 2.2Z',
        fill: true
      },
      { d: 'M4.2 4.2C4 5.8 5 6.6 6.4 6.4C6.6 5 5.8 4 4.2 4.2Z', fill: true }
    ],
    lines: [[1, 0.28]]
  }
}

const n = v => String(Math.round(v * 100) / 100)

/** מעתיק נתיב למקום אחר: x′ = ax + cy + e,  y′ = bx + dy + f. הנתיבים באותיות גדולות (מיקום מוחלט) */
function moved(d, [a, b, c, dd, e, f]) {
  let x = 0,
    y = 0
  const point = (px, py) => {
    x = px
    y = py
    return n(a * px + c * py + e) + ' ' + n(b * px + dd * py + f)
  }
  return d.replace(/([A-Z])([^A-Z]*)/g, (_, cmd, rest) => {
    if (cmd === 'Z') return 'Z'
    const v = (rest.match(/-?(?:\d+\.?\d*|\.\d+)/g) || []).map(Number)
    if (cmd === 'H') return 'L' + point(v[0], y)
    if (cmd === 'V') return 'L' + point(x, v[0])
    const out = []
    for (let i = 0; i < v.length; i += 2) out.push(point(v[i], v[i + 1]))
    return cmd + out.join(' ')
  })
}

/** המסגרת כולה: רשימת נתיבים. box – הקצה החיצוני, size – רוחב העיטור, הכל בפיקסלים
 * @param {string} style @param {{ x: number, y: number, w: number, h: number }} box @param {number} size
 * @returns {{ d: string, fill?: boolean, w: number }[]} */
export function ornamentPaths(style, { x, y, w, h }, size) {
  const spec = CHAINS[style] || CORNERS[style],
    line = CORNERS[style],
    s = (size * (line?.size || 1)) / 10,
    corner = s * 10,
    right = x + w,
    bottom = y + h,
    /** @type {Map<Stroke, string[]>} */
    out = new Map(),
    put = (part, m) => out.set(part, [...(out.get(part) || []), moved(part.d, m)])
  // כל פינה היא היפוך של הפינה הימנית העליונה
  for (const part of spec.corner) {
    put(part, [-s, 0, 0, s, right, y])
    put(part, [s, 0, 0, s, x, y])
    put(part, [-s, 0, 0, -s, right, bottom])
    put(part, [s, 0, 0, -s, x, bottom])
  }
  const paths = [],
    across = Math.max(0, w - 2 * corner),
    down = Math.max(0, h - 2 * corner)
  if (line)
    for (const [at, width] of line.lines) {
      const o = at * s
      paths.push({
        d:
          `M${n(x + corner)} ${n(y + o)}h${n(across)}M${n(x + corner)} ${n(bottom - o)}h${n(across)}` +
          `M${n(x + o)} ${n(y + corner)}v${n(down)}M${n(right - o)} ${n(y + corner)}v${n(down)}`,
        w: width * s
      })
    }
  else {
    // מספר שלם של יחידות בכל צד: היחידה נמתחת מעט
    const nx = Math.max(1, Math.round(across / corner)),
      ny = Math.max(1, Math.round(down / corner)),
      kx = across / nx / 10,
      ky = down / ny / 10
    for (const part of CHAINS[style].tile) {
      for (let i = 0; i < nx; i++) {
        put(part, [kx, 0, 0, s, x + corner + i * kx * 10, y])
        put(part, [kx, 0, 0, -s, x + corner + i * kx * 10, bottom])
      }
      for (let i = 0; i < ny; i++) {
        put(part, [0, ky, s, 0, x, y + corner + i * ky * 10])
        put(part, [0, ky, -s, 0, right, y + corner + i * ky * 10])
      }
    }
  }
  for (const [part, list] of out) paths.push({ d: list.join(''), fill: part.fill, w: (part.w || 0) * s })
  return paths
}
