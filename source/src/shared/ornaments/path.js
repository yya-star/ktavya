// © רושם
// @ts-check
// נתיבים של עיטורים. ברשומה הנתיב כתוב כמו ב־SVG, באותיות גדולות בלבד (מיקום מוחלט). כאן הוא נקרא לצורה אחת –
// תחילה (M), קו (L), עקומה (C) וסגירה (Z) – שאפשר להזיז, לשקף ולמתוח, ולכתוב גם ל־SVG וגם ל־Word

/** @typedef {[('M' | 'L' | 'C' | 'Z'), ...number[]]} Seg */
/** x′ = ax + cy + e,  y′ = bx + dy + f @typedef {[number, number, number, number, number, number]} Matrix */

/** כמה מספרים אחרי כל אות */
const SIZE = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 }
const NUMBER = /-?(?:\d+\.?\d*|\.\d+)/g
export const PATH = /^M(?:[MLHVCSQTAZ]|-?(?:\d+\.?\d*|\.\d+)|[\s,])*$/

/** @type {Map<string, Seg[]>} */
const known = new Map()
/** @param {string} d @returns {Seg[]} */
export function readPath(d) {
  let got = known.get(d)
  if (!got) known.set(d, (got = parse(d)))
  return got
}

function parse(d) {
  if (!PATH.test(d)) throw Error('נתיב שאינו תקין: ' + d.slice(0, 40))
  /** @type {Seg[]} */
  const out = []
  let x = 0,
    y = 0,
    // תחילת הצורה הנוכחית: לשם חוזרים אחרי Z
    x0 = 0,
    y0 = 0,
    /** נקודת הבקרה הקודמת, בשביל S ו־T @type {[string, number, number]} */
    before = ['', 0, 0]
  const curve = (x1, y1, x2, y2, x3, y3) => {
    out.push(['C', x1, y1, x2, y2, x3, y3])
    x = x3
    y = y3
  }
  const quad = (cx, cy, ex, ey) => {
    curve(x + ((cx - x) * 2) / 3, y + ((cy - y) * 2) / 3, ex + ((cx - ex) * 2) / 3, ey + ((cy - ey) * 2) / 3, ex, ey)
    before = ['Q', cx, cy]
  }
  const mirrored = kind => (before[0] === kind ? [2 * x - before[1], 2 * y - before[2]] : [x, y])
  for (const [, cmd, rest] of d.matchAll(/([A-Z])([^A-Z]*)/g)) {
    const v = (rest.match(NUMBER) || []).map(Number),
      size = SIZE[cmd]
    if (size ? !v.length || v.length % size : v.length) throw Error('מספר ערכים שגוי אחרי ' + cmd + ': ' + rest)
    if (cmd === 'Z') {
      out.push(['Z'])
      x = x0
      y = y0
      before = ['', 0, 0]
      continue
    }
    for (let i = 0; i < v.length; i += size) {
      const n = v.slice(i, i + size)
      if (cmd === 'C' || cmd === 'S') {
        const [x1, y1] = cmd === 'C' ? n : mirrored('C'),
          [x2, y2, x3, y3] = n.slice(-4)
        curve(x1, y1, x2, y2, x3, y3)
        before = ['C', x2, y2]
      } else if (cmd === 'Q') quad(n[0], n[1], n[2], n[3])
      else if (cmd === 'T') {
        const [cx, cy] = mirrored('Q')
        quad(cx, cy, n[0], n[1])
      } else {
        before = ['', 0, 0]
        if (cmd === 'A') for (const c of arc(x, y, n)) curve(...c)
        else {
          x = cmd === 'V' ? x : n[0]
          y = cmd === 'V' ? n[0] : cmd === 'H' ? y : n[1]
          const move = cmd === 'M' && i === 0
          out.push([move ? 'M' : 'L', x, y])
          if (move) [x0, y0] = [x, y]
        }
      }
    }
  }
  return out
}

/** קשת של אליפסה כעקומות, עד רבע סיבוב בכל אחת (לפי נספח ההמרה שבתקן SVG)
 * @returns {[number, number, number, number, number, number][]} */
function arc(x1, y1, [r1, r2, turn, large, sweep, x2, y2]) {
  let rx = Math.abs(r1),
    ry = Math.abs(r2)
  if (!rx || !ry || (x1 === x2 && y1 === y2)) return [[x1, y1, x2, y2, x2, y2]]
  const phi = (turn * Math.PI) / 180,
    cos = Math.cos(phi),
    sin = Math.sin(phi),
    dx = (x1 - x2) / 2,
    dy = (y1 - y2) / 2,
    px = cos * dx + sin * dy,
    py = cos * dy - sin * dx,
    // רדיוס קטן מדי גדל עד שהקשת מגיעה
    grow = Math.sqrt(Math.max(1, (px / rx) ** 2 + (py / ry) ** 2))
  rx *= grow
  ry *= grow
  const under = (rx * py) ** 2 + (ry * px) ** 2,
    k = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, ((rx * ry) ** 2 - under) / under)),
    ox = (k * rx * py) / ry,
    oy = (-k * ry * px) / rx,
    cx = cos * ox - sin * oy + (x1 + x2) / 2,
    cy = sin * ox + cos * oy + (y1 + y2) / 2,
    from = Math.atan2((py - oy) / ry, (px - ox) / rx)
  let angle = Math.atan2((-py - oy) / ry, (-px - ox) / rx) - from
  if (sweep && angle < 0) angle += 2 * Math.PI
  if (!sweep && angle > 0) angle -= 2 * Math.PI
  const steps = Math.max(1, Math.ceil(Math.abs(angle) / (Math.PI / 2) - 1e-6)),
    step = angle / steps,
    t = (4 / 3) * Math.tan(step / 4),
    at = (u, v) => [cx + rx * cos * u - ry * sin * v, cy + rx * sin * u + ry * cos * v]
  return Array.from({ length: steps }, (_, i) => {
    const a = from + i * step,
      b = a + step,
      [ax, ay] = at(Math.cos(a) - t * Math.sin(a), Math.sin(a) + t * Math.cos(a)),
      [bx, by] = at(Math.cos(b) + t * Math.sin(b), Math.sin(b) - t * Math.cos(b)),
      [ex, ey] = i === steps - 1 ? [x2, y2] : at(Math.cos(b), Math.sin(b))
    return [ax, ay, bx, by, ex, ey]
  })
}

/** מעביר כל נקודה דרך to @param {Seg[]} segs @param {(x: number, y: number) => [number, number]} to @returns {Seg[]} */
export const mapPath = (segs, to) =>
  segs.map(([cmd, ...v]) => {
    const out = []
    for (let i = 0; i < v.length; i += 2) out.push(...to(v[i], v[i + 1]))
    return /** @type {Seg} */ ([cmd, ...out])
  })
/** @param {Seg[]} segs @param {Matrix} m */
export const movePath = (segs, [a, b, c, d, e, f]) => mapPath(segs, (x, y) => [a * x + c * y + e, b * x + d * y + f])

/** מספר בנתיב, בשתי ספרות אחרי הנקודה @param {number} v */
export const num = v => String(Math.round(v * 100) / 100)
/** @param {Seg[]} segs @returns {string} הערך של d ב־SVG */
export const writePath = segs => segs.map(([cmd, ...v]) => cmd + v.map(num).join(' ')).join('')

/** המלבן שמכיל את כל הנקודות, גם נקודות הבקרה @param {Seg[]} segs @returns {[number, number, number, number]} */
export function pathBounds(segs) {
  const xs = segs.flatMap(([, ...v]) => v.filter((_, i) => i % 2 === 0)),
    ys = segs.flatMap(([, ...v]) => v.filter((_, i) => i % 2 === 1))
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
}
