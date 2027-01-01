// @ts-check
// גבולות העמוד כ־SVG אחד בגודל הדף. לכל צד קו או כמה קווים; מסגרת מעוטרת – מספריית העיטורים (ornaments)
import { ornamentShapes } from '../../shared/ornaments/compose.js'
import { ornament } from '../../shared/ornaments/registry.js'
import { shapesMarkup } from '../../shared/ornaments/svg.js'
import { isOrnament } from '../../doc/pagedecor.js'

const PT = 96 / 72
const n = v => String(Math.round(v * 100) / 100)

/** הקווים שמרכיבים את הגבול: [המרחק של אמצע הקו מהקצה החיצוני, העובי] @returns {[number, number][]} */
function strokes(style, t) {
  const thin = Math.max(1, t / 3),
    gap = Math.max(1.5, t / 2)
  if (style === 'double')
    return [
      [t / 2, t],
      [t * 1.5 + Math.max(1.5, t), t]
    ]
  if (style === 'thickthin')
    return [
      [t / 2, t],
      [t + gap + thin / 2, thin]
    ]
  if (style === 'thinthick')
    return [
      [thin / 2, thin],
      [thin + gap + t / 2, t]
    ]
  return [[t / 2, t]]
}
/** כמה הגבול תופס מהקצה החיצוני פנימה, בפיקסלים @param {import('../../doc/pagedecor.js').Border} b */
function borderDepth(b) {
  const t = b.width * PT
  if (isOrnament(b.style)) return t
  if (b.style === 'wave') return t + 4
  const [at, w] = strokes(b.style, t).at(-1) || [0, 0]
  return at + w / 2
}

/** הקצה החיצוני של הגבול בעמוד @param {import('../../doc/pagedecor.js').Border} b @param {import('./draw.js').PageBox} box */
export function borderRect(b, box) {
  const d = Object.fromEntries(Object.entries(b.dist).map(([k, v]) => [k, v * PT]))
  if (b.from === 'page') return { x: d.l, y: d.t, w: box.w - d.l - d.r, h: box.h - d.t - d.b }
  const deep = borderDepth(b),
    top = (b.hf ? box.headTop : box.top) - d.t - deep,
    bottom = (b.hf ? box.footBottom : box.bottom) - d.b - deep,
    left = box.left - d.l - deep,
    right = box.right - d.r - deep
  return { x: left, y: top, w: box.w - left - right, h: box.h - top - bottom }
}

const DASH = {
  dotted: t => ({ dash: `0 ${n(Math.max(3, t * 2))}`, cap: 'round' }),
  dashed: t => ({ dash: `${n(Math.max(5, t * 4))} ${n(Math.max(3, t * 2.5))}`, cap: 'butt' })
}

// קו גלי לאורך צד: from ו־to על הציר, at – מרחק הציר השני
function wavePath(from, to, at, across, deep) {
  const steps = Math.max(2, Math.round((to - from) / 5)),
    step = (to - from) / steps,
    p = (a, b) => (across ? n(a) + ' ' + n(b) : n(b) + ' ' + n(a))
  let d = 'M' + p(from, at)
  for (let i = 0; i < steps; i++)
    d += 'Q' + p(from + (i + 0.5) * step, at + (i % 2 ? -deep : deep)) + ' ' + p(from + (i + 1) * step, at)
  return d
}

// בסדרת פינות העובי הוא של המסגרת כולה, והפינה עצמה רחבה ממנו
const CORNER = 3.5
/** הציור של מסגרת מעוטרת סביב מלבן, על המסך וב־Word @param {string} id @param {import('../../shared/ornaments/compose.js').Rect} rect
 * @param {number} t העובי, ביחידות של המלבן */
export function ornateShapes(id, rect, t) {
  const rec = ornament(id)
  return rec ? ornamentShapes(rec, rect, rec.kind === 'corner' ? t * CORNER : t) : []
}

/** @param {import('../../doc/pagedecor.js').Border} b @param {import('./draw.js').PageBox} box
 * @returns {string} SVG; '' כשאין לגבול מקום בעמוד */
export function borderSvg(b, box) {
  const r = borderRect(b, box),
    t = b.width * PT
  if (!(r.w > 20 && r.h > 20)) return ''
  const parts = []
  const add = (d, width, more = '') =>
    parts.push(`<path d="${d}" fill="none" stroke="${b.color}" stroke-width="${n(width)}"${more}/>`)
  if (isOrnament(b.style)) parts.push(shapesMarkup(ornateShapes(b.style, r, t), { color: b.color, min: 0.5 }))
  else {
    const all = b.sides === 'trbl',
      has = s => b.sides.includes(s),
      style = DASH[b.style]?.(t),
      more = style ? ` stroke-dasharray="${style.dash}" stroke-linecap="${style.cap}"` : ''
    for (const [at, width] of strokes(b.style, t)) {
      const o = b.style === 'wave' ? at + 2 : at,
        x0 = r.x + o,
        x1 = r.x + r.w - o,
        y0 = r.y + o,
        y1 = r.y + r.h - o
      if (b.style === 'wave') {
        for (const [side, y] of [
          ['t', y0],
          ['b', y1]
        ])
          if (has(side)) add(wavePath(x0, x1, y, true, 3.5), width)
        for (const [side, x] of [
          ['l', x0],
          ['r', x1]
        ])
          if (has(side)) add(wavePath(y0, y1, x, false, 3.5), width)
      } else if (all) add(`M${n(x0)} ${n(y0)}H${n(x1)}V${n(y1)}H${n(x0)}Z`, width, more)
      else {
        // צד בלי שכן נמשך עד הקצה, וליד שכן – עד אמצע הקו שלו
        const end = (side, line, edge) => n(has(side) ? line : edge)
        const L = end('l', x0 - width / 2, r.x),
          R = end('r', x1 + width / 2, r.x + r.w),
          T = end('t', y0 - width / 2, r.y),
          B = end('b', y1 + width / 2, r.y + r.h)
        if (has('t')) add(`M${L} ${n(y0)}H${R}`, width, more)
        if (has('b')) add(`M${L} ${n(y1)}H${R}`, width, more)
        if (has('l')) add(`M${n(x0)} ${T}V${B}`, width, more)
        if (has('r')) add(`M${n(x1)} ${T}V${B}`, width, more)
      }
    }
    if (b.shadow) {
      const s = Math.max(3, t * 2.5),
        right = r.x + r.w,
        bottom = r.y + r.h
      parts.push(
        `<path d="M${n(right)} ${n(r.y + s)}h${n(s)}V${n(bottom + s)}H${n(r.x + s)}v${n(-s)}H${n(right)}Z" fill="${b.color}"/>`
      )
    }
  }
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${n(box.w)}" height="${n(box.h)}" ` +
    `viewBox="0 0 ${n(box.w)} ${n(box.h)}">${parts.join('')}</svg>`
  )
}
