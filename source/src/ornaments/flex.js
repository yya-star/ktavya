// @ts-check
// ציור שמתאים את עצמו לתיבה בכל גודל, בלי לדעת אותה מראש: עיטור של כותרת (הטקסט שלה נשבר לשורה או לשלוש) ומסגרת של אות
// פתיחה. החלקים מעוגנים לקצוות התיבה ולאמצע שלה, והקווים שביניהם נמשכים. על המסך זו תמונת SVG אחת שמחשבת את המקומות
// באחוזים (flexSvg), וב־Word – אותן צורות במידות שחושבו (flexShapes)
import { inks } from './svg.js'
import { mapPath, readPath } from './path.js'

/** מקום בתיבה: חלק מהרוחב או מהגובה באחוזים, ועוד תוספת ביחידות (100 = גודל האות) @typedef {[number, number]} At */
/** @typedef {'main' | 'light' | 'tint'} Tone */
/** @typedef {{ d: string, fill?: boolean, w?: number, tone?: Tone, round?: boolean }} Ink */
/** ציור בגודל קבוע (paths, סביב הנקודה x,y), או מלבן מנקודה לנקודה (from, to).
 * both – גם בשיקוף: x לצד השני, y למטה, xy לארבע הפינות. tall – הציור הוא בגובה הזה, ונמתח מהנקודה y עד downTo
 * @typedef {{ x: At, y: At, paths: Ink[], both?: 'x' | 'y' | 'xy', tall?: number, downTo?: At }} Fixed
 * @typedef {{ from: [At, At], to: [At, At], tone?: Tone, both?: 'x' | 'y' | 'xy' }} Bar
 * @typedef {Fixed | Bar} Part */

const n = v => String(Math.round(v * 100) / 100)
const flip = ([p, d]) => /** @type {At} */ ([100 - p, -d])
/** השיקופים של חלק, כולל הוא עצמו @param {string} [both] @returns {[boolean, boolean][]} */
const turns = both => [
  [false, false],
  ...(both === 'x' || both === 'xy' ? /** @type {[boolean, boolean][]} */ ([[true, false]]) : []),
  ...(both === 'y' || both === 'xy' ? /** @type {[boolean, boolean][]} */ ([[false, true]]) : []),
  ...(both === 'xy' ? /** @type {[boolean, boolean][]} */ ([[true, true]]) : [])
]

// ---------- SVG ----------
/** @param {Part[]} parts @param {{ unit: number, color?: string | null }} look unit – פיקסלים ליחידה */
export function flexSvg(parts, { unit, color }) {
  const ink = inks({ color }),
    place = ([p, d]) =>
      d ? (p ? `calc(${p}% ${d < 0 ? '-' : '+'} ${n(Math.abs(d) * unit)}px)` : n(d * unit) + 'px') : p + '%',
    size = ([p, d], [q, e]) => place([q - p, e - d])
  let seq = 0
  /** @param {Ink} s */
  const path = s => {
    const tone = ink[s.tone || 'main']
    return s.fill
      ? `<path d='${s.d}' fill='${tone}'/>`
      : `<path d='${s.d}' fill='none' stroke='${tone}' stroke-width='${n(s.w || 1)}'${s.round ? " stroke-linecap='round' stroke-linejoin='round'" : ''}/>`
  }
  const body = parts
    .map(part => {
      if ('from' in part)
        return turns(part.both)
          .map(([fx, fy]) => {
            const [x0, y0] = part.from,
              [x1, y1] = part.to,
              [ax, bx] = fx ? [flip(x1), flip(x0)] : [x0, x1],
              [ay, by] = fy ? [flip(y1), flip(y0)] : [y0, y1]
            return `<rect style='x:${place(ax)};y:${place(ay)};width:${size(ax, bx)};height:${size(ay, by)}' fill='${ink[part.tone || 'main']}'/>`
          })
          .join('')
      const id = 'p' + seq++,
        { tall, downTo } = part,
        copies = turns(part.both).map(([fx, fy], i) => {
          const inside = i
              ? `<use href='#${id}'/>`
              : `<g id='${id}' fill-rule='evenodd'>${part.paths.map(path).join('')}</g>`,
            [px, dx] = fx ? flip(part.x) : part.x,
            sx = fx ? -unit : unit
          if (tall && downTo) {
            // נמתח לגובה: מערכת צירים פנימית שגובהה tall
            const [top, end] = fy ? [flip(downTo), flip(part.y)] : [part.y, downTo]
            return (
              `<svg x='${px}%' style='y:${place(top)};height:${size(top, end)}' width='1' viewBox='0 0 1 ${tall}' preserveAspectRatio='none' overflow='visible'>` +
              `<g transform='${fy ? `translate(0 ${tall}) scale(1 -1) ` : ''}translate(${n(dx * unit)} 0) scale(${n4(sx)} 1)'>${inside}</g></svg>`
            )
          }
          const [py, dy] = fy ? flip(part.y) : part.y
          return (
            `<svg x='${px}%' y='${py}%' overflow='visible'>` +
            `<g transform='translate(${n(dx * unit)} ${n(dy * unit)}) scale(${n4(sx)} ${n4(fy ? -unit : unit)})'>${inside}</g></svg>`
          )
        })
      return copies.join('')
    })
    .join('')
  return `<svg xmlns='http://www.w3.org/2000/svg'>${body}</svg>`
}
const n4 = v => String(Math.round(v * 1e4) / 1e4)

// ---------- צורות ----------
/** @param {Part[]} parts @param {{ w: number, h: number }} box @param {number} unit מידה של יחידה אחת, ביחידות של box
 * @returns {import('./compose.js').Shape[]} */
export function flexShapes(parts, { w, h }, unit) {
  const X = ([p, d]) => (p * w) / 100 + d * unit,
    Y = ([p, d]) => (p * h) / 100 + d * unit
  const out = parts.flatMap(part => {
    const all = turns(part.both)
    if ('from' in part) {
      const [x0, x1] = [X(part.from[0]), X(part.to[0])],
        [y0, y1] = [Y(part.from[1]), Y(part.to[1])]
      return [
        shape(
          { d: '', fill: true, tone: part.tone },
          unit,
          all.flatMap(([fx, fy]) => {
            const [a, b] = fx ? [w - x1, w - x0] : [x0, x1],
              [c, d] = fy ? [h - y1, h - y0] : [y0, y1]
            return /** @type {import('./path.js').Seg[]} */ ([
              ['M', a, c],
              ['L', b, c],
              ['L', b, d],
              ['L', a, d],
              ['Z']
            ])
          })
        )
      ]
    }
    const x = X(part.x),
      y = Y(part.y),
      down = part.tall && part.downTo ? (Y(part.downTo) - y) / part.tall : unit
    return part.paths.map(s =>
      shape(
        s,
        unit,
        all.flatMap(([fx, fy]) =>
          mapPath(readPath(s.d), (px, py) => {
            const ax = x + px * unit,
              ay = y + py * down
            return [fx ? w - ax : ax, fy ? h - ay : ay]
          })
        )
      )
    )
  })
  // כל צורה נשארת לעצמה גם ב־Word: צורות מאותו צבע חופפות כאן, ובנתיב אחד החפיפה הייתה פותחת חור
  return out.map((s, i) => ({ ...s, own: i }))
}
/** @param {Ink} ink @param {number} unit @param {import('./path.js').Seg[]} path @returns {any} */
const shape = ({ fill = false, w = 0, tone = 'main', round = false }, unit, path) => ({
  ...{ path, fill, w: w * unit, tone, round }
})
