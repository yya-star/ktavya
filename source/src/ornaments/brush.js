// @ts-check
// כלי ציור לעיטורים קטנים שבנויים מענפים, סלסולים ועלים: כל פונקציה מחזירה נתיב (d) של שטח מלא, בצורה של format.js.
// משיכת מכחול משנה עובי לאורכה, ולכן היא שטח ולא קו

/** @typedef {[number, number]} Point */
const n = v => String(Math.round(v * 10) / 10)
const at = ([x, y]) => n(x) + ' ' + n(y)

/** נקודות לאורך עקומה חלקה שעוברת בכל הנקודות @param {Point[]} pts @param {number} steps בין נקודה לנקודה */
function along(pts, steps) {
  /** @type {Point[]} */
  const out = []
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b, c, d] = [pts[i - 1] || pts[i], pts[i], pts[i + 1], pts[i + 2] || pts[i + 1]]
    for (let k = 0; k < steps; k++) {
      const t = k / steps,
        mix = j =>
          0.5 *
          (2 * b[j] +
            (c[j] - a[j]) * t +
            (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t +
            (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t)
      out.push([mix(0), mix(1)])
    }
  }
  return [...out, pts[pts.length - 1]]
}

/** משיכת מכחול לאורך הנקודות @param {Point[]} pts @param {number} from עובי בתחילה @param {number} most באמצע
 * @param {number} to בסוף @param {number} [steps] */
export function brush(pts, from, most, to, steps = 3) {
  const line = along(pts, steps),
    last = line.length - 1,
    side = sign =>
      line.map(([x, y], i) => {
        const [ax, ay] = line[Math.max(0, i - 1)],
          [bx, by] = line[Math.min(last, i + 1)],
          len = Math.hypot(bx - ax, by - ay) || 1,
          t = i / last,
          w = (sign * (from + (to - from) * t + (most - (from + to) / 2) * Math.sin(Math.PI * t))) / 2
        return /** @type {Point} */ ([x - ((by - ay) / len) * w, y + ((bx - ax) / len) * w])
      }),
    edge = [...side(1), ...side(-1).reverse()]
  let d = 'M' + at(edge[0])
  edge.slice(1).forEach((p, i) => {
    const next = edge[i + 2] || edge[0]
    d += 'Q' + at(p) + ' ' + at([(p[0] + next[0]) / 2, (p[1] + next[1]) / 2])
  })
  return d + 'Z'
}

/** נקודות של סלסול שמתכנס למרכז @param {number} cx @param {number} cy @param {number} r רדיוס התחלה
 * @param {number} angle זווית התחלה במעלות @param {number} turns סיבובים; שלילי – נגד כיוון השעון
 * @param {number} [least] הרדיוס בסוף, כחלק מהראשון @returns {Point[]} */
export function curl(cx, cy, r, angle, turns, least = 0.18) {
  const steps = Math.ceil(Math.abs(turns) * 8)
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps,
      a = ((angle + 360 * turns * t) * Math.PI) / 180,
      k = r * (1 - (1 - least) * t ** 0.8)
    return [cx + k * Math.cos(a), cy + k * Math.sin(a)]
  })
}

/** עלה מחודד @param {number} x @param {number} y הבסיס @param {number} angle לאן, במעלות (90 – למטה)
 * @param {number} len @param {number} [wide] @param {number} [bend] כמה הקצה פונה הצידה */
export function leaf(x, y, angle, len, wide = len * 0.36, bend = 0) {
  const a = (angle * Math.PI) / 180,
    to = (u, v) => at([x + u * Math.cos(a) - v * Math.sin(a), y + u * Math.sin(a) + v * Math.cos(a)])
  return (
    `M${at([x, y])}C${to(len * 0.2, -wide * 0.75)} ${to(len * 0.65, -wide * 0.7 + bend * 0.4)} ${to(len, bend)}` +
    `C${to(len * 0.75, wide * 0.6 + bend * 0.4)} ${to(len * 0.25, wide * 0.65)} ${at([x, y])}Z`
  )
}

/** @param {number} x @param {number} y @param {number} r */
export const dot = (x, y, r) =>
  `M${at([x - r, y])}A${n(r)} ${n(r)} 0 1 1 ${at([x + r, y])}A${n(r)} ${n(r)} 0 1 1 ${at([x - r, y])}Z`
/** מעוין @param {number} x @param {number} y @param {number} w חצי רוחב @param {number} h חצי גובה */
export const gem = (x, y, w, h = w) => `M${at([x - w, y])}L${at([x, y - h])}L${at([x + w, y])}L${at([x, y + h])}Z`
/** @param {number} x @param {number} y @param {number} w @param {number} h */
export const block = (x, y, w, h) => `M${at([x, y])}H${n(x + w)}V${n(y + h)}H${n(x)}Z`
