// © רושם
// @ts-check
// מניח עיטור במלבן: מרשומה ומידות לרשימת צורות סופית, באותן יחידות של המלבן. הציור במסך, בהדפסה וב־Word נבנה מאותן
// צורות, ולכן הוא זהה בכולם
import { mapPath, movePath, readPath } from './path.js'

/** @typedef {{ x: number, y: number, w: number, h: number }} Rect */
/** @typedef {{ path: import('./path.js').Seg[], fill: boolean, w: number, tone: 'main' | 'light' | 'tint', round: boolean,
 *   own?: number }} Shape own – הצורה לא מתאחדת ב־Word עם אחרות מאותו צבע */
/** @typedef {import('./format.js').Stroke} Stroke */
/** @typedef {import('./path.js').Matrix} Matrix */

/** @param {import('./format.js').Ornament} rec @param {Rect} rect
 * @param {number} [thick] עובי מסגרת, או רוחב כל פינה @returns {Shape[]} */
export function ornamentShapes(rec, rect, thick = 0) {
  if (rec.kind === 'frame') return frameShapes(rec, rect, thick)
  return rec.kind === 'corner' && thick ? cornerShapes(rec, rect, thick) : pieceShapes(rec, rect)
}

// ---------- ציור שלם ----------
/** ציר אחד של ציור במלבן באורך total @returns {(v: number) => number} */
function axis(size, zone, total, s) {
  if (!zone) return v => (total - size * s) / 2 + v * s
  const [a, b] = zone,
    from = a * s,
    to = total - (size - b) * s
  return v => (v <= a ? v * s : v >= b ? total - (size - v) * s : from + ((v - a) / (b - a)) * (to - from))
}
/** ציר הרוחב של ציור שמשתקף: האזור שנמתח בחצי השמאלי נמתח גם בחצי הימני, והאמצע נשאר כמו שהוא */
function bothSides(size, zone, total, s) {
  const half = axis(size / 2, zone, total / 2, s)
  return v => (v <= size / 2 ? half(v) : total - half(size - v))
}
const WIDEST = 1.3 // כמה שער יכול להתרחב ביחס לציור שלו
/** @param {import('./format.js').Piece} rec @param {Rect} rect */
function placeIn({ kind, box, stretch, mirror, hidden }, rect) {
  const { y, h } = rect,
    // בעמוד לרוחב השער נמתח רק מעט, ועומד באמצע: עמודים וקשתות שנמתחים בלי גבול מאבדים את הצורה. ציור של צורת
    // שער ישנה (hidden) נשאר כמו שהיה
    w = kind === 'gate' && !hidden ? Math.min(rect.w, (h * box[0] * WIDEST) / box[1]) : rect.w,
    x = rect.x + (rect.w - w) / 2,
    s = Math.min(w / box[0], h / box[1]),
    sideways = mirror && stretch?.x && stretch.x[1] <= box[0] / 2 ? bothSides : axis,
    ax = sideways(box[0], stretch?.x, w, s),
    ay = axis(box[1], stretch?.y, h, s)
  return { s, to: /** @returns {[number, number]} */ (px, py) => [x + ax(px), y + ay(py)] }
}
/** @param {import('./format.js').Piece} rec @param {Rect} rect @returns {Shape[]} */
function pieceShapes(rec, rect) {
  const { s, to } = placeIn(rec, rect)
  return rec.paths.map(stroke => {
    const own = readPath(stroke.d),
      both = rec.mirror && !stroke.once ? [...own, ...movePath(own, [-1, 0, 0, 1, rec.box[0], 0])] : own
    return shape(stroke, mapPath(both, to), s)
  })
}
/** @param {Stroke} stroke @param {import('./path.js').Seg[]} path @param {number} s @returns {Shape} */
const shape = ({ fill = false, w = 0, tone = 'main', round = false }, path, s) => ({
  ...{ path, fill, w: w * s, tone, round }
})

/** גודל טבעי של ציור במקום ברוחב room; mm – מילימטר ביחידות של room; share – רוחב אחר, כחלק מהמקום
 * @param {import('./format.js').Piece} rec @param {number} room @param {number} mm @param {number} [share] */
export function pieceSize(rec, room, mm, share) {
  const [bw, bh] = rec.box,
    own = (rec.size || 0) * mm,
    part = (share || rec.wide || (own ? 0 : 0.6)) * room
  if (rec.stretch?.x && own) return { w: Math.min(room, Math.max(own, part)), h: (own * bh) / bw }
  const w = Math.min(room, share ? part : own || part)
  return { w, h: (w * bh) / bw }
}

// ---------- מסגרת ----------
/** שיקוף של הפינה השמאלית העליונה לכל אחת מהארבע @param {Rect} r @param {number} s @returns {Matrix[]} */
const atCorners = ({ x, y, w, h }, s) => [
  [-s, 0, 0, s, x + w, y],
  [s, 0, 0, s, x, y],
  [-s, 0, 0, -s, x + w, y + h],
  [s, 0, 0, -s, x, y + h]
]
/** אוסף עותקים של אותו חלק לצורה אחת */
function collector() {
  /** @type {Map<Stroke, Shape>} */
  const out = new Map(),
    /** @type {Map<string, Shape>} */
    lines = new Map()
  return {
    /** @param {Stroke[]} paths @param {number} s @param {Matrix[]} places */
    put(paths, s, places) {
      for (const stroke of paths) {
        const got = out.get(stroke) || shape(stroke, [], s)
        for (const m of places) got.path.push(...movePath(readPath(stroke.d), m))
        out.set(stroke, got)
      }
    },
    /** @param {import('./format.js').Line} line @param {number} s @param {import('./path.js').Seg[]} path */
    line({ w, tone = 'main' }, s, path) {
      const key = `${w}|${tone}`,
        got = lines.get(key) || shape({ d: '', w, tone }, [], s)
      got.path.push(...path)
      lines.set(key, got)
    },
    shapes: () => [...lines.values(), ...out.values()]
  }
}
/** @param {import('./format.js').Piece} rec @param {Rect} rect @param {number} thick */
function cornerShapes(rec, rect, thick) {
  const all = collector(),
    s = thick / rec.box[0]
  all.put(rec.paths, s, atCorners(rect, s))
  return all.shapes()
}

const LAP = 0.3 // ביחידות הציור
/** @param {import('./format.js').Frame} rec @param {Rect} rect @param {number} thick @returns {Shape[]} */
function frameShapes(rec, rect, thick) {
  const s = thick / rec.band,
    all = collector(),
    { x, y, w, h } = rect,
    right = x + w,
    bottom = y + h,
    [cw, ch] = (rec.corner?.box || [0, 0]).map(v => v * s)
  if (rec.corner) all.put(rec.corner.paths, s, atCorners(rect, s))
  for (const line of rec.rules || []) {
    const o = line.at * s,
      sides = line.sides || 'trbl'
    if (sides === 'trbl')
      all.line(line, s, [
        ['M', x + o, y + o],
        ['L', right - o, y + o],
        ['L', right - o, bottom - o],
        ['L', x + o, bottom - o],
        ['Z']
      ])
    else
      for (const side of sides)
        all.line(line, s, straight(side, side === 't' || side === 'b' ? [x, right] : [y, bottom], o))
  }
  function straight(side, [from, to], o) {
    const at = { t: y + o, b: bottom - o, l: x + o, r: right - o }[side] || 0,
      across = side === 't' || side === 'b'
    return /** @type {import('./path.js').Seg[]} */ ([
      ['M', ...(across ? [from, at] : [at, from])],
      ['L', ...(across ? [to, at] : [at, to])]
    ])
  }
  if (!rec.corner) return all.shapes()

  // לכל צד: מה שבין הפינות, חוץ מהמקום של הציור שבאמצע
  const { middle } = rec
  for (const side of 'tblr') {
    const across = side === 't' || side === 'b',
      [from, to] = across ? [x + cw, right - cw] : [y + ch, bottom - ch],
      room = Math.max(0, to - from),
      half = middle && (middle.on || 'trbl').includes(side) ? (middle.box[0] * s) / 2 : 0,
      centre = (from + to) / 2,
      runs =
        half && room > 2 * half
          ? [
              [from, centre - half],
              [centre + half, to]
            ]
          : [[from, to]]
    /** מהמקום לאורך הצד ולעומק, אל העמוד @returns {Matrix} */
    const along = (at, k) =>
      ({
        t: /** @type {Matrix} */ ([k, 0, 0, s, at, y]),
        b: /** @type {Matrix} */ ([k, 0, 0, -s, at, bottom]),
        l: /** @type {Matrix} */ ([0, k, s, 0, x, at]),
        r: /** @type {Matrix} */ ([0, k, -s, 0, right, at])
      })[side]
    if (runs.length > 1 && middle) all.put(middle.paths, s, [along(centre - half, s)])
    for (const [a, b] of runs) {
      // הקו נכנס מעט לתוך הפינה: שני קצוות שרק נוגעים זה בזה נראים על המסך כמו סדק
      const lap = [a === from ? LAP * s : 0, b === to ? LAP * s : 0]
      for (const line of rec.lines || [])
        if ((line.sides || 'trbl').includes(side))
          all.line(line, s, straight(side, [a - lap[0], b + lap[1]], line.at * s))
      const upright = !across && rec.side,
        unit = upright || rec.edge
      if (!unit || b - a <= 0) continue
      const step = (upright ? unit.box[1] : unit.box[0]) * s,
        // מספר שלם של יחידות: היחידה נמתחת מעט
        count = Math.max(1, Math.round((b - a) / step)),
        k = ((b - a) / count / step) * s,
        size = step * (k / s)
      all.put(
        unit.paths,
        s,
        Array.from({ length: count }, (_, i) => {
          const at = a + i * size
          if (!upright) return along(at, k)
          return /** @type {Matrix} */ (side === 'l' ? [s, 0, 0, k, x, at] : [-s, 0, 0, k, right, at])
        })
      )
    }
  }
  return all.shapes()
}

// ---------- מקום הטקסט ----------
/** המלבן הפנוי לטקסט בתוך מסגרת או שער @param {import('./format.js').Ornament} rec @param {Rect} rect
 * @param {number} thick @returns {Rect} */
export function openingOf(rec, rect, thick) {
  if (rec.kind === 'frame') {
    const k = thick / rec.band,
      d = (rec.inner ?? rec.band) * k,
      // ציור שבאמצע הצד העליון או התחתון (כתר, מנורה) יורד לפעמים עמוק יותר מהמסגרת
      end = side => (rec.middle && (rec.middle.on || 'trbl').includes(side) ? Math.max(d, rec.middle.box[1] * k) : d),
      top = end('t')
    return {
      ...{ x: rect.x + d, y: rect.y + top },
      ...{ w: Math.max(1, rect.w - 2 * d), h: Math.max(1, rect.h - top - end('b')) }
    }
  }
  if (!rec.open) return rect
  const { to } = placeIn(rec, rect),
    [x, y] = to(rec.open[0], rec.open[1]),
    [x2, y2] = to(rec.open[0] + rec.open[2], rec.open[1] + rec.open[3])
  return { x, y, w: x2 - x, h: y2 - y }
}
