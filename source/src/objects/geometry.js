// @ts-check
// הצורות עצמן: לכל צורה – מסלול SVG במלבן של w על h, והמקום שנשאר בה לטקסט. גאומטריה בלבד.

const f = n => Math.round(n * 100) / 100
/** @param {number[][]} points */
const poly = points => 'M' + points.map(p => p.map(f).join(' ')).join('L') + 'Z'
// מצולע משוכלל שממלא את המלבן: קודקוד אחד למעלה
const regular = (n, w, h, from = -Math.PI / 2) => {
  const raw = Array.from({ length: n }, (_, i) => [
    Math.cos(from + (i * 2 * Math.PI) / n),
    Math.sin(from + (i * 2 * Math.PI) / n)
  ])
  return stretch(raw, w, h)
}
function stretch(raw, w, h) {
  const xs = raw.map(p => p[0]),
    ys = raw.map(p => p[1]),
    [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  return raw.map(([x, y]) => [((x - x0) / (x1 - x0)) * w, ((y - y0) / (y1 - y0)) * h])
}
const star = (w, h) =>
  stretch(
    Array.from({ length: 10 }, (_, i) => {
      const r = i % 2 ? 0.382 : 1,
        a = -Math.PI / 2 + (i * Math.PI) / 5
      return [r * Math.cos(a), r * Math.sin(a)]
    }),
    w,
    h
  )
const rounded = (x, y, w, h, r) =>
  `M${f(x + r)} ${f(y)}H${f(x + w - r)}A${f(r)} ${f(r)} 0 0 1 ${f(x + w)} ${f(y + r)}V${f(y + h - r)}A${f(r)} ${f(r)} 0 0 1 ${f(x + w - r)} ${f(y + h)}H${f(x + r)}A${f(r)} ${f(r)} 0 0 1 ${f(x)} ${f(y + h - r)}V${f(y + r)}A${f(r)} ${f(r)} 0 0 1 ${f(x + r)} ${f(y)}Z`

// חץ עבה לימין; שאר הכיוונים – אותן נקודות, הפוכות או מסובבות
const thick = (w, h) => {
  const head = Math.min(w * 0.5, h * 0.6)
  return [
    [0, h * 0.25],
    [w - head, h * 0.25],
    [w - head, 0],
    [w, h / 2],
    [w - head, h],
    [w - head, h * 0.75],
    [0, h * 0.75]
  ]
}
const callout = (w, h) => {
  const body = h * 0.76,
    r = Math.min(w, body) * 0.14
  return (
    `M${f(r)} 0H${f(w - r)}A${f(r)} ${f(r)} 0 0 1 ${f(w)} ${f(r)}V${f(body - r)}A${f(r)} ${f(r)} 0 0 1 ${f(w - r)} ${f(body)}` +
    `H${f(w * 0.84)}L${f(w * 0.8)} ${f(h)}L${f(w * 0.64)} ${f(body)}H${f(r)}A${f(r)} ${f(r)} 0 0 1 0 ${f(body - r)}V${f(r)}A${f(r)} ${f(r)} 0 0 1 ${f(r)} 0Z`
  )
}
const brace = (w, h) => {
  const x = w / 2,
    r = Math.min(x, h / 6)
  return `M0 0Q${f(x)} 0 ${f(x)} ${f(r)}V${f(h / 2 - r)}Q${f(x)} ${f(h / 2)} ${f(w)} ${f(h / 2)}Q${f(x)} ${f(h / 2)} ${f(x)} ${f(h / 2 + r)}V${f(h - r)}Q${f(x)} ${f(h)} 0 ${f(h)}`
}

/**
 * name – השם בגלריה; size – גודל התחלתי במ״מ; open – קו פתוח, בלי מילוי ובלי טקסט;
 * text – המקום לטקסט [ימין־שמאל, למעלה, למטה] כחלק מהצורה; ends – בקו: באיזה צד יש ראש חץ.
 * @type {Record<string, { name: string, size: [number, number], path: (w: number, h: number) => string, open?: boolean, text?: [number, number, number], ends?: string }>}
 */
export const SHAPES = {
  rect: { name: 'מלבן', size: [50, 28], path: (w, h) => `M0 0H${f(w)}V${f(h)}H0Z`, text: [0, 0, 0] },
  round: {
    name: 'מלבן מעוגל',
    size: [50, 28],
    path: (w, h) => rounded(0, 0, w, h, Math.min(w, h) * 0.17),
    text: [0.03, 0.03, 0.03]
  },
  ellipse: {
    name: 'אליפסה',
    size: [45, 30],
    path: (w, h) =>
      `M0 ${f(h / 2)}A${f(w / 2)} ${f(h / 2)} 0 0 1 ${f(w)} ${f(h / 2)}A${f(w / 2)} ${f(h / 2)} 0 0 1 0 ${f(h / 2)}Z`,
    text: [0.146, 0.146, 0.146]
  },
  triangle: {
    name: 'משולש',
    size: [40, 35],
    path: (w, h) =>
      poly([
        [w / 2, 0],
        [w, h],
        [0, h]
      ]),
    text: [0.25, 0.5, 0]
  },
  diamond: {
    name: 'מעוין',
    size: [40, 32],
    path: (w, h) =>
      poly([
        [w / 2, 0],
        [w, h / 2],
        [w / 2, h],
        [0, h / 2]
      ]),
    text: [0.25, 0.25, 0.25]
  },
  pentagon: { name: 'מחומש', size: [36, 34], path: (w, h) => poly(regular(5, w, h)), text: [0.19, 0.24, 0] },
  hexagon: { name: 'משושה', size: [42, 36], path: (w, h) => poly(regular(6, w, h, 0)), text: [0.17, 0.14, 0.14] },
  star: { name: 'כוכב', size: [36, 34], path: (w, h) => poly(star(w, h)), text: [0.31, 0.36, 0.24] },
  arrowR: {
    name: 'חץ עבה ימינה',
    size: [45, 24],
    path: (w, h) => poly(thick(w, h)),
    text: [0.1, 0.25, 0.25]
  },
  arrowL: {
    name: 'חץ עבה שמאלה',
    size: [45, 24],
    path: (w, h) => poly(thick(w, h).map(([x, y]) => [w - x, y])),
    text: [0.1, 0.25, 0.25]
  },
  arrowU: {
    name: 'חץ עבה למעלה',
    size: [24, 40],
    path: (w, h) => poly(thick(h, w).map(([x, y]) => [y, h - x])),
    text: [0.25, 0.2, 0]
  },
  arrowD: {
    name: 'חץ עבה למטה',
    size: [24, 40],
    path: (w, h) => poly(thick(h, w).map(([x, y]) => [y, x])),
    text: [0.25, 0, 0.2]
  },
  callout: { name: 'בועת דיבור', size: [50, 34], path: callout, text: [0.02, 0.02, 0.25] },
  brace: { name: 'סוגר מסולסל', size: [8, 40], path: brace, open: true },
  line: { name: 'קו', size: [60, 4], path: (w, h) => `M0 ${f(h / 2)}H${f(w)}`, open: true, ends: '' },
  arrow: { name: 'חץ', size: [60, 6], path: (w, h) => `M0 ${f(h / 2)}H${f(w)}`, open: true, ends: 'l' },
  arrow2: { name: 'חץ דו־כיווני', size: [60, 6], path: (w, h) => `M0 ${f(h / 2)}H${f(w)}`, open: true, ends: 'lr' }
}

export const SHAPE_ORDER = [
  ['קווים', ['line', 'arrow', 'arrow2', 'brace']],
  ['צורות', ['rect', 'round', 'ellipse', 'triangle', 'diamond', 'pentagon', 'hexagon', 'star', 'callout']],
  ['חצים עבים', ['arrowR', 'arrowL', 'arrowU', 'arrowD']]
]
