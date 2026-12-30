// @ts-check
// ציור צורה ותיבת טקסט: מילוי, קו, ראשי חצים, צל והטקסט שבפנים. מחזיר את גוף ה־SVG, בפיקסלים.
import { SHAPES } from './geometry.js'
import { PT, round, ruler, textLine, wrapLines } from './typeset.js'

const SHADE = 4 // המרחק של הצל

function strokeOf(s) {
  if (!s.stroke) return 'stroke="none"'
  const w = s.sw * PT,
    dash = { dash: `${round(w * 4)} ${round(w * 3)}`, dot: `${round(w)} ${round(w * 2)}` }[s.dash]
  return `stroke="${s.stroke}" stroke-width="${round(w)}" stroke-linejoin="${s.type === 'rect' ? 'miter' : 'round'}"${dash ? ` stroke-dasharray="${dash}"` : ''}`
}

/** האזור של הטקסט בתוך הצורה @param {any} s @param {number} w @param {number} h */
function textArea(s, w, h) {
  const [side, top, bottom] = SHAPES[s.type].text || [0, 0, 0],
    pad = s.pad * (96 / 25.4),
    edge = s.stroke ? s.sw * PT : 0
  return {
    x: w * side + pad + edge,
    y: h * top + pad + edge,
    w: Math.max(4, w * (1 - 2 * side) - 2 * (pad + edge)),
    h: h * (1 - top - bottom) - 2 * (pad + edge),
    edges: 2 * (pad + edge)
  }
}

/** הגובה שהטקסט צריך, במ״מ (לתיבה שגדלה עם הטקסט, ולאזהרה בחלון) @param {any} s */
export function neededHeight(s) {
  if (SHAPES[s.type].open || !s.text) return 0
  const w = (s.w * 96) / 25.4,
    size = s.size * PT,
    rule = ruler(s, size),
    [, top, bottom] = SHAPES[s.type].text || [0, 0, 0],
    area = textArea(s, w - shade(s), 100),
    lines = wrapLines(s.text, area.w, rule)
  const px = (lines.length * rule.leading + area.edges) / (1 - top - bottom) + shade(s)
  return (Math.ceil(px) * 25.4) / 96
}
const shade = s => (s.shadow ? SHADE : 0)

function lineBody(s, w, h) {
  const thick = s.sw * PT,
    head = s.stroke ? Math.min(w / 3, Math.max(7, thick * 4)) : 0,
    y = h / 2,
    ends = SHAPES[s.type].ends || '',
    [a, b] = [ends.includes('l') ? head * 0.8 : 0, ends.includes('r') ? head * 0.8 : 0],
    tip = (x, dir) =>
      `<path d="M${round(x)} ${round(y)}l${round(dir * head)} ${round(-head * 0.42)}v${round(head * 0.84)}Z" fill="${s.stroke}"/>`
  return (
    `<path d="M${round(a)} ${round(y)}H${round(w - b)}" fill="none" ${strokeOf(s)}/>` +
    (head && a ? tip(0, 1) : '') +
    (head && b ? tip(w, -1) : '')
  )
}

function textBody(s, w, h) {
  if (!s.text.trim() || SHAPES[s.type].open) return ''
  const size = s.size * PT,
    rule = ruler(s, size),
    area = textArea(s, w, h),
    lines = wrapLines(s.text, area.w, rule),
    tall = lines.length * rule.leading,
    free = area.h - tall,
    top = area.y + { top: 0, middle: free / 2, bottom: free }[s.valign],
    x = area.x + { right: area.w, center: area.w / 2, left: 0 }[s.align],
    base = (rule.leading - rule.ascent - rule.descent) / 2 + rule.ascent
  return lines.map((line, i) => (line ? textLine(line, x, top + i * rule.leading + base, s.align) : '')).join('')
}

/** @param {any} s @param {number} width @param {number} height */
export function drawShape(s, width, height) {
  const shape = SHAPES[s.type]
  if (shape.ends != null) return lineBody(s, width, height)
  const [w, h] = [width - shade(s), height - shade(s)],
    edge = s.stroke ? Math.min(s.sw * PT, w / 2, h / 2) : 0,
    d = shape.path(w - edge, h - edge),
    at = o => `transform="translate(${round(edge / 2 + o)} ${round(edge / 2 + o)})"`
  const fill = shape.open ? '' : s.fill
  const shadow =
    s.shadow && (fill || s.stroke)
      ? `<path d="${d}" ${at(SHADE)} fill="${fill ? '#000' : 'none'}" stroke="${s.stroke ? '#000' : 'none'}" stroke-width="${round(edge)}" stroke-linejoin="round" opacity=".28"/>`
      : ''
  return shadow + `<path d="${d}" ${at(0)} fill="${fill || 'none'}" ${strokeOf(s)}/>` + textBody(s, w, h)
}
