// @ts-check
// כתב מעוצב: אותיות גדולות עם קו מתאר, צל או עומק, בשורה ישרה, בקשת או בגל.
import { PT, esc, isRtl, round, ruler } from './typeset.js'

const BEND = 2 // כמה רדיאנים תופסת הקשת

const LTR = /[A-Za-z0-9\u00c0-\u024f](?:[A-Za-z0-9\u00c0-\u024f .,:%/'-]*[A-Za-z0-9\u00c0-\u024f%])?/g
const MIRROR = { '(': ')', ')': '(', '[': ']', ']': '[', '<': '>', '>': '<' }
const letters = s => [...new Intl.Segmenter('he', { granularity: 'grapheme' }).segment(s)].map(x => x.segment)

/** סדר האותיות כפי שרואים אותן משמאל לימין @param {string} line */
export function visualOrder(line) {
  if (!isRtl(line)) return letters(line)
  const runs = []
  let at = 0
  const rtl = s =>
    letters(s)
      .map(c => MIRROR[c] || c)
      .reverse()
  for (const m of line.matchAll(LTR)) {
    runs.push(rtl(line.slice(at, m.index)), letters(m[0]))
    at = m.index + m[0].length
  }
  runs.push(rtl(line.slice(at)))
  return runs.reverse().flat()
}

// כל אות על המסלול: x לאורך השורה → מקום וזווית
function curveOf(warp, length, size) {
  if (warp === 'wave') {
    const tall = size * 0.32,
      k = (2 * Math.PI) / length
    return x => ({ x, y: -tall * Math.sin(k * x), turn: (Math.atan(-tall * k * Math.cos(k * x)) * 180) / Math.PI })
  }
  const r = length / BEND,
    sign = warp === 'up' ? 1 : -1
  return x => {
    const a = (x - length / 2) / r
    return { x: length / 2 + r * Math.sin(a), y: sign * r * (1 - Math.cos(a)), turn: (sign * a * 180) / Math.PI }
  }
}

/** האותיות והמידות (בפיקסלים, סביב נקודת מוצא כלשהי) @param {any} s */
function place(s) {
  const size = s.size * PT,
    rule = ruler(s, size),
    lines = s.text.split('\n').filter(x => x.trim())
  const box = { x0: 0, x1: 1, y0: 0, y1: 1 }
  let body = ''
  if (s.warp === 'none') {
    const widths = lines.map(rule.width),
      wide = Math.max(1, ...widths)
    lines.forEach((line, i) => {
      body += `<text x="${round(wide / 2)}" y="${round(rule.ascent + i * rule.leading)}" text-anchor="middle" direction="${isRtl(line) ? 'rtl' : 'ltr'}">${esc(line)}</text>`
    })
    Object.assign(box, { x1: wide, y1: rule.ascent + rule.descent + Math.max(0, lines.length - 1) * rule.leading })
    return { body, box, size }
  }
  const glyphs = visualOrder(lines.join(' ')).map(c => ({ c, w: rule.width(c) })),
    length = Math.max(
      1,
      glyphs.reduce((sum, g) => sum + g.w, 0)
    ),
    curve = curveOf(s.warp, length, size),
    marks = []
  let x = 0
  for (const { c, w } of glyphs) {
    const p = curve(x + w / 2),
      a = (p.turn * Math.PI) / 180
    x += w
    if (c.trim())
      body += `<text transform="translate(${round(p.x)} ${round(p.y)}) rotate(${round(p.turn)})" x="${round(-w / 2)}">${esc(c)}</text>`
    for (const dx of [-w / 2, w / 2])
      for (const dy of [-rule.ascent, rule.descent])
        marks.push([p.x + dx * Math.cos(a) - dy * Math.sin(a), p.y + dx * Math.sin(a) + dy * Math.cos(a)])
  }
  if (marks.length) {
    const xs = marks.map(m => m[0]),
      ys = marks.map(m => m[1])
    Object.assign(box, { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) })
  }
  return { body, box, size }
}

export const darker = hex =>
  '#' +
  [1, 3, 5]
    .map(i =>
      Math.round(parseInt(hex.slice(i, i + 2), 16) * 0.55)
        .toString(16)
        .padStart(2, '0')
    )
    .join('')

// שכבות הציור מהאחורית לקדמית: [הזזה, מילוי, קו, עובי]
function layers(s, size) {
  const fill = s.fill || 'none',
    stroke = s.stroke || 'none',
    sw = s.sw * PT,
    step = Math.max(1, size * 0.018)
  switch (s.art) {
    case 'outline':
      return [[0, fill, stroke, sw]]
    case 'hollow':
      return [[0, 'none', s.stroke || s.fill || '#000000', sw]]
    case 'shadow':
      return [
        [step * 3, '#b3b3b3', 'none', 0],
        [0, fill, 'none', 0]
      ]
    case 'block':
      return [
        ...Array.from({ length: 6 }, (_, i) => [step * (6 - i), darker(s.fill || '#7f7f7f'), 'none', 0]),
        [0, fill, 'none', 0]
      ]
    case 'double':
      return [
        [0, stroke, stroke, sw * 2 + step * 4],
        [0, '#ffffff', '#ffffff', step * 4],
        [0, fill, 'none', 0]
      ]
    default:
      return [[0, fill, 'none', 0]]
  }
}

/** גודל הציור נקבע מהאותיות, ולכן הוא חוזר עם הגוף @param {any} s @returns {{ body: string, w: number, h: number }} */
export function drawArt(s) {
  const { body, box, size } = place(s),
    all = layers(s, size),
    edge = Math.max(1, ...all.map(l => Number(l[3]) / 2)),
    shift = Math.max(...all.map(l => Number(l[0])))
  const use = all
    .map(
      ([o, fill, stroke, sw]) =>
        `<use href="#t" transform="translate(${round(Number(o))} ${round(Number(o))})" fill="${fill}" stroke="${stroke}" stroke-width="${round(Number(sw))}" stroke-linejoin="round"/>`
    )
    .join('')
  return {
    body: `<defs><g id="t">${body}</g></defs><g transform="translate(${round(edge - box.x0)} ${round(edge - box.y0)})">${use}</g>`,
    w: box.x1 - box.x0 + 2 * edge + shift,
    h: box.y1 - box.y0 + 2 * edge + shift
  }
}
