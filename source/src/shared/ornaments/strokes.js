// © רושם
// @ts-check
// כלי הציור של העיטורים: פונקציות קצרות שכותבות נתיב (d) או מזיזות אותו. בעזרתן רשומה בתיקייה data נשארת קריאה –
// "עלה כאן, סלסול שם" – ולא שורות של מספרים
import { movePath, num, readPath, writePath } from './path.js'

/** @typedef {import('./format.js').Stroke} Stroke */
/** @typedef {[number, number]} Point */

const pt = (x, y) => num(x) + ' ' + num(y)
const rad = deg => (deg * Math.PI) / 180

// ---------- צורות ----------
export const circle = (x, y, r) =>
  `M${pt(x - r, y)}A${pt(r, r)} 0 1 1 ${pt(x + r, y)}A${pt(r, r)} 0 1 1 ${pt(x - r, y)}Z`
/** כמה עיגולים בנתיב אחד @param {...[number, number, number]} list [x, y, רדיוס] */
export const circles = (...list) => list.map(c => circle(...c)).join('')
export const box = (x, y, w, h) => `M${pt(x, y)}H${num(x + w)}V${num(y + h)}H${num(x)}Z`
export const diamond = (x, y, rx, ry = rx) => `M${pt(x, y - ry)}L${pt(x + rx, y)}L${pt(x, y + ry)}L${pt(x - rx, y)}Z`
/** עלה מחודד: מהבסיס בנקודה, בכיוון deg (0 – ימינה, 90 – למטה), באורך וברוחב. bend – כמה הקצה נוטה הצידה */
export const leaf = (x, y, deg, long, wide, bend = 0) =>
  moved(
    `M0 0C${pt(long * 0.2, -wide * 0.72)} ${pt(long * 0.65, bend * 0.4 - wide * 0.58)} ${pt(long, bend)}` +
      `C${pt(long * 0.72, bend * 0.4 + wide * 0.58)} ${pt(long * 0.25, wide * 0.72)} 0 0Z`,
    { x, y, deg }
  )
/** פרח של עלי כותרת סביב נקודה, מרדיוס r0 עד r1. לא ארבעה: זה נראה כמו צלב */
export const petals = (x, y, count, r0, r1, wide, from = -90) =>
  Array.from({ length: count }, (_, i) => {
    const deg = from + (i * 360) / count
    return leaf(x + r0 * Math.cos(rad(deg)), y + r0 * Math.sin(rad(deg)), deg, r1 - r0, wide)
  }).join('')
/** מגן דוד: שני משולשים */
export const star = (x, y, r) =>
  [-90, 90]
    .map(a => [0, 120, 240].map(b => pt(x + r * Math.cos(rad(a + b)), y + r * Math.sin(rad(a + b)))))
    .map(p => `M${p.join('L')}Z`)
    .join('')

// ---------- עקומות ----------
/** קו חלק שעובר בכל הנקודות @param {Point[]} points @param {boolean} [closed] */
export function through(points, closed = false) {
  const at = i =>
    closed ? points[(i + points.length) % points.length] : points[Math.min(points.length - 1, Math.max(0, i))]
  let d = 'M' + pt(...points[0])
  for (let i = 0; i < points.length - (closed ? 0 : 1); i++) {
    const [a, b, c, e] = [at(i - 1), at(i), at(i + 1), at(i + 2)]
    d +=
      `C${pt(b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6)} ` +
      `${pt(c[0] - (e[0] - b[0]) / 6, c[1] - (e[1] - b[1]) / 6)} ${pt(...c)}`
  }
  return d + (closed ? 'Z' : '')
}
/** סלסול שנכנס פנימה: מתחיל על המעגל ברדיוס r בזווית from, ומסתובב turns סיבובים (שלילי – נגד כיוון השעון) */
export function curl(x, y, r, from, turns, end = 0.18) {
  const steps = Math.max(3, Math.round(Math.abs(turns) * 6)),
    dt = 1 / steps,
    // המקום על הסלסול, והכיוון שלו שם: כך הוא ממשיך בלי שבירה גבעול שמגיע אליו במשיק
    at = t => {
      const a = rad(from + 360 * turns * t),
        now = r * (1 - (1 - end) * t),
        spin = 2 * Math.PI * turns * now,
        shrink = -r * (1 - end)
      return {
        p: [x + now * Math.cos(a), y + now * Math.sin(a)],
        v: [shrink * Math.cos(a) - spin * Math.sin(a), shrink * Math.sin(a) + spin * Math.cos(a)]
      }
    }
  let d = 'M' + pt(...at(0).p)
  for (let i = 0; i < steps; i++) {
    const [a, b] = [at(i * dt), at((i + 1) * dt)],
      k = dt / 3
    d += `C${pt(a.p[0] + a.v[0] * k, a.p[1] + a.v[1] * k)} ${pt(b.p[0] - b.v[0] * k, b.p[1] - b.v[1] * k)} ${pt(...b.p)}`
  }
  return d
}
/** אותו סלסול כנקודות, להמשך של גבעול שנכתב בנקודות: brush([[0, 0], [20, 5], ...spiral(…)], …) @returns {Point[]} */
export const spiral = (x, y, r, from, turns, end = 0.18) => {
  const steps = Math.ceil(Math.abs(turns) * 8)
  return Array.from({ length: steps + 1 }, (_, i) => {
    const a = rad(from + (360 * turns * i) / steps),
      now = r * (1 - (1 - end) * (i / steps) ** 0.8)
    return /** @type {Point} */ ([x + now * Math.cos(a), y + now * Math.sin(a)])
  })
}
/** מחבר נתיבים לקו אחד: כל נתיב ממשיך מהמקום שבו הקודם נגמר */
export const joined = (first, ...rest) => first + rest.map(d => d.replace(/^M[^A-Z]*/, '')).join('')

/** נקודות במרחקים שווים לאורך קו פתוח @param {string} d @param {number} each כמה לכל קטע @returns {Point[]} */
function evenly(d, each) {
  /** @type {Point[]} */
  const dense = []
  let [x, y] = [0, 0],
    curves = 0
  for (const [cmd, ...v] of readPath(d)) {
    if (cmd === 'C') {
      const [x1, y1, x2, y2, x3, y3] = v
      curves++
      for (let i = 1; i <= 12; i++) {
        const t = i / 12,
          u = 1 - t,
          [a, b, c, e] = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t]
        dense.push([a * x + b * x1 + c * x2 + e * x3, a * y + b * y1 + c * y2 + e * y3])
      }
    } else dense.push([v[0], v[1]])
    ;[x, y] = v.slice(-2)
  }
  const far = [0]
  for (let i = 1; i < dense.length; i++)
    far.push(far[i - 1] + Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1]))
  const count = Math.max(6, curves * each),
    total = far[far.length - 1]
  return Array.from(
    { length: count + 1 },
    (_, i) =>
      dense[
        Math.max(
          0,
          far.findIndex(v => v >= (total * i) / count - 1e-6)
        )
      ]
  )
}

/** משיכת מכחול: שטח לאורך קו פתוח, שהרוחב שלו משתנה לפי widths (מתחילת הקו ועד סופו)
 * @param {string | Point[]} path נתיב, או נקודות שהקו עובר בהן @param {...number} widths */
export function brush(path, ...widths) {
  // בין שתי נקודות הקטע קצר, ודי לו בפחות
  const line = typeof path === 'string' ? evenly(path, 4) : evenly(through(path), 2)
  const wide = t => {
    const at = t * (widths.length - 1),
      i = Math.min(widths.length - 2, Math.floor(at))
    return widths[i] + (widths[i + 1] - widths[i]) * (at - i)
  }
  /** @type {[Point[], Point[]]} */
  const sides = [[], []]
  line.forEach((p, i) => {
    const a = line[Math.max(0, i - 1)],
      b = line[Math.min(line.length - 1, i + 1)],
      dx = b[0] - a[0],
      dy = b[1] - a[1],
      k = wide(i / (line.length - 1)) / 2 / (Math.hypot(dx, dy) || 1)
    sides[0].push([p[0] - dy * k, p[1] + dx * k])
    sides[1].unshift([p[0] + dy * k, p[1] - dx * k])
  })
  return through(sides[0]) + 'L' + through(sides[1]).slice(1) + 'Z'
}

// ---------- הזזה ושיקוף ----------
/** @typedef {{ x?: number, y?: number, deg?: number, k?: number, flip?: boolean }} Move
 * k – גודל; flip – שיקוף לרוחב לפני הסיבוב */
/** @param {string} d @param {Move} move */
export function moved(d, { x = 0, y = 0, deg = 0, k = 1, flip = false }) {
  const c = Math.cos(rad(deg)) * k,
    s = Math.sin(rad(deg)) * k,
    f = flip ? -1 : 1
  return writePath(movePath(readPath(d), [f * c, f * s, -s, c, x, y]))
}
/** כמה קווים יחד, עם העובי שלהם @param {Stroke[]} strokes @param {Move} move @returns {Stroke[]} */
export const placed = (strokes, move) =>
  strokes.map(s => ({ ...s, d: moved(s.d, move), ...(s.w ? { w: s.w * (move.k || 1) } : {}) }))
/** חזרה count פעמים, במרחק dx, dy */
export const repeated = (d, count, dx, dy = 0) =>
  Array.from({ length: count }, (_, i) => moved(d, { x: dx * i, y: dy * i })).join('')
/** שיקוף לרוחב סביב x */
export const mirrored = (d, x) => moved(d, { x: 2 * x, flip: true })
/** הנתיב יחד עם השיקוף שלו סביב x */
export const pair = (d, x) => d + mirrored(d, x)
/** הנתיב יחד עם השיקוף שלו סביב האלכסון: בפינה, אותו דבר בשני הצדדים */
export const diag = d => d + writePath(movePath(readPath(d), [0, 1, 1, 0, 0, 0]))
/** קו שמקיף פינה במרחק at מהקצה */
export const elbow = (at, size) => `M${pt(at, size)}V${num(at)}H${num(size)}`
