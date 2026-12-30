// @ts-check
// ציור תרשים: עמודות, קווים או עוגה. הקטגוריות מסודרות מימין לשמאל וציר הערכים בצד ימין, כמו שקוראים בעברית.
import { PT, round, ruler, textLine, wrapLines } from './typeset.js'

export const COLORS = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647']
export const GRAYS = ['#262626', '#9a9a9a', '#5c5c5c', '#c4c4c4', '#7a7a7a', '#404040', '#b0b0b0', '#dcdcdc']
const DASHES = ['', '6 3', '2 3', '10 3', '8 3 2 3', '4 2']
const INK = '#1f1f1f'
const SOFT = '#595959'
const GRID = '#dedede'
const BAR = 24
const GAP = 2

export const number = v => (Math.round(v * 100) / 100).toLocaleString('en-US')
const colorsOf = s => (s.gray ? GRAYS : COLORS)

/** שנתות עגולות שמכסות את הערכים, תמיד כולל אפס @param {number[]} values */
export function ticks(values, wanted = 5) {
  const low = Math.min(0, ...values),
    high = Math.max(0, ...values),
    span = high - low || 1,
    rough = span / wanted,
    unit = 10 ** Math.floor(Math.log10(rough)),
    step = [1, 2, 2.5, 5, 10].map(k => k * unit).find(k => k >= rough) || unit * 10
  const from = Math.floor(low / step + 1e-9),
    to = Math.max(from + 1, Math.ceil(high / step - 1e-9))
  return Array.from({ length: to - from + 1 }, (_, i) => +((from + i) * step).toPrecision(12))
}

const label = (s, x, y, side, color = SOFT, more = '') => textLine(s, x, y, side, ` fill="${color}"${more}`)
// מספר על עמודה או נקודה: שוליים לבנים, כדי שקו רשת שעובר מאחוריו לא יחתוך אותו
const HALO = ' stroke="#fff" stroke-width="3" stroke-linejoin="round" paint-order="stroke"'

/** מקרא בשורה אחת או יותר, במרכז @returns {{ body: string, h: number }} */
function legend(names, colors, width, top, rule, size) {
  const items = names.map((name, i) => ({ name, color: colors[i % colors.length], w: rule.width(name) + size * 1.9 }))
  const rows = [[]]
  let used = 0
  for (const item of items) {
    if (used + item.w > width && rows.at(-1).length) {
      rows.push([])
      used = 0
    }
    rows.at(-1).push(item)
    used += item.w
  }
  let body = ''
  rows.forEach((row, r) => {
    let x = width / 2 + row.reduce((sum, i) => sum + i.w, 0) / 2
    const y = top + r * rule.leading + rule.ascent
    for (const item of row) {
      body += `<rect x="${round(x - size * 0.8)}" y="${round(y - size * 0.68)}" width="${round(size * 0.7)}" height="${round(size * 0.7)}" rx="2" fill="${item.color}"/>`
      body += label(item.name, x - size * 1.1, y, 'right', INK)
      x -= item.w
    }
  })
  return { body, h: rows.length * rule.leading }
}

// עמודה עם קצה מעוגל בצד הערך, וישרה בצד הציר
function column(x, y0, y1, w, color) {
  const h = Math.abs(y1 - y0),
    r = Math.min(4, w / 2, h),
    d = y1 < y0 ? 1 : -1 // כלפי מעלה או מטה
  if (h < 0.2) return ''
  return `<path d="M${round(x)} ${round(y0)}V${round(y1 + d * r)}Q${round(x)} ${round(y1)} ${round(x + r)} ${round(y1)}H${round(x + w - r)}Q${round(x + w)} ${round(y1)} ${round(x + w)} ${round(y1 + d * r)}V${round(y0)}Z" fill="${color}"/>`
}

function bars({ s, band, center, y, colors, rule, size }) {
  const n = s.series.length,
    w = Math.max(1, Math.min(BAR, (band * 0.76 - GAP * (n - 1)) / n)),
    total = w * n + GAP * (n - 1)
  const fits = s.values && s.series.every(r => r.values.every(v => v == null || rule.width(number(v)) <= w + GAP + 3))
  let body = ''
  s.series.forEach((r, k) =>
    r.values.forEach((v, i) => {
      if (v == null) return
      const x = center(i) + total / 2 - (k + 1) * w - k * GAP
      body += column(x, y(0), y(v), w, colors[k])
      if (fits)
        body += label(number(v), x + w / 2, v < 0 ? y(v) + rule.ascent + 1 : y(v) - size * 0.3, 'center', INK, HALO)
    })
  )
  return body
}

function lines({ s, center, y, colors, size }) {
  let body = ''
  const last = s.labels.length - 1
  s.series.forEach((r, k) => {
    let d = '',
      pen = false
    r.values.forEach((v, i) => {
      if (v != null) d += (pen ? 'L' : 'M') + round(center(i)) + ' ' + round(y(v))
      pen = v != null
    })
    body += `<path d="${d}" fill="none" stroke="${colors[k]}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"${s.gray && DASHES[k] ? ` stroke-dasharray="${DASHES[k]}"` : ''}/>`
    r.values.forEach((v, i) => {
      if (v == null) return
      body += `<circle cx="${round(center(i))}" cy="${round(y(v))}" r="4" fill="${colors[k]}" stroke="#fff" stroke-width="2"/>`
      // סדרה אחת – ערך על כל נקודה; כמה סדרות – רק בסוף הקו, כדי שהמספרים לא יעלו זה על זה
      if (s.values && s.series.length === 1) body += label(number(v), center(i), y(v) - size * 0.7, 'center', INK, HALO)
      else if (s.values && i === last) body += label(number(v), center(i) - 7, y(v) + size * 0.35, 'right', INK, HALO)
    })
  })
  return body
}

function plot(s, box, rule, size) {
  const values = s.series.flatMap(r => r.values.filter(v => v != null)),
    marks = ticks(values.length ? values : [1]),
    axis = Math.max(...marks.map(v => rule.width(number(v)))) + 6,
    left = box.x + (s.chart === 'line' && s.values && s.series.length > 1 ? size : 0),
    right = box.x + box.w - axis,
    band = (right - left) / s.labels.length,
    center = i => right - band * (i + 0.5)
  const names = s.labels.map(t => {
    const rows = wrapLines(t, Math.max(size, band - 4), rule)
    return rows.length > 2 ? [rows[0], rows[1].slice(0, -1) + '…'] : rows
  })
  const deep = Math.max(...names.map(r => r.length)) * rule.leading + 3,
    top = box.y + rule.leading * 0.8,
    bottom = box.y + box.h - deep,
    [low, high] = [marks[0], marks.at(-1)],
    y = v => bottom - ((v - low) / (high - low)) * (bottom - top)
  let body = ''
  for (const v of marks) {
    body += `<path d="M${round(left)} ${round(y(v))}H${round(right)}" stroke="${v ? GRID : '#8c8c8c'}" stroke-width="1"/>`
    body += label(number(v), box.x + box.w, y(v) + size * 0.33, 'right')
  }
  body += (s.chart === 'bar' ? bars : lines)({ s, band, center, y, colors: colorsOf(s), rule, size })
  names.forEach((rows, i) =>
    rows.forEach((t, r) => {
      if (t) body += label(t, center(i), bottom + 3 + rule.ascent + r * rule.leading, 'center')
    })
  )
  return body
}

/** הפרוסות של העוגה: הסדרה הראשונה, ערכים חיוביים; יותר משמונה – השאר ביחד @param {any} s */
export function slices(s) {
  const all = s.labels.map((name, i) => ({ name, v: s.series[0].values[i] })).filter(x => x.v > 0)
  if (all.length <= COLORS.length) return all
  const keep = all.slice(0, COLORS.length - 1)
  return [...keep, { name: 'אחר', v: all.slice(COLORS.length - 1).reduce((sum, x) => sum + x.v, 0) }]
}

// על צבע בהיר הטקסט כהה, ועל כהה – לבן (לפי בהירות יחסית)
const light = hex => {
  const [r, g, b] = [1, 3, 5].map(i => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2)
  return r * 0.2126 + g * 0.7152 + b * 0.0722 > 0.25
}

function pie(s, box, rule, size) {
  const parts = slices(s),
    total = parts.reduce((sum, x) => sum + x.v, 0),
    r = Math.min(box.w, box.h) / 2 - 2,
    cx = box.x + box.w / 2,
    cy = box.y + box.h / 2,
    colors = colorsOf(s)
  let a = -Math.PI / 2,
    body = ''
  const at = (angle, k = 1) => `${round(cx + r * k * Math.cos(angle))} ${round(cy + r * k * Math.sin(angle))}`
  parts.forEach(({ v }, i) => {
    const part = v / total,
      b = a + part * 2 * Math.PI,
      mid = (a + b) / 2,
      color = colors[i]
    body +=
      part > 0.9999
        ? `<circle cx="${round(cx)}" cy="${round(cy)}" r="${round(r)}" fill="${color}"/>`
        : `<path d="M${round(cx)} ${round(cy)}L${at(a)}A${round(r)} ${round(r)} 0 ${part > 0.5 ? 1 : 0} 1 ${at(b)}Z" fill="${color}" stroke="#fff" stroke-width="${GAP}" stroke-linejoin="round"/>`
    const percent = Math.round(part * 100) + '%',
      room = 2 * r * 0.66 * Math.sin(Math.min(Math.PI / 2, part * Math.PI))
    if (s.values && room > rule.width(percent) + 4 && room > size) {
      const [x, y] = at(mid, part > 0.9999 ? 0 : 0.66)
        .split(' ')
        .map(Number)
      body += label(percent, x, y + size * 0.35, 'center', light(color) ? INK : '#ffffff')
    }
    a = b
  })
  return body
}

/** @param {any} s @param {number} w @param {number} h */
export function drawChart(s, w, h) {
  const size = s.size * PT,
    rule = ruler(s, size),
    pad = 6
  let top = pad,
    body = `<rect width="${round(w)}" height="${round(h)}" fill="#fff"/>`
  if (s.title) {
    const big = ruler({ ...s, bold: true }, size * 1.3)
    for (const line of wrapLines(s.title, w - 2 * pad, big)) {
      body += label(line, w / 2, top + big.ascent, 'center', INK, ` font-size="${round(size * 1.3)}" font-weight="700"`)
      top += big.leading
    }
  }
  const isPie = s.chart === 'pie',
    names = isPie ? slices(s).map(x => x.name) : s.series.map(x => x.name)
  let bottom = h - pad
  // סדרה אחת לא צריכה מקרא – הכותרת אומרת מה מצויר; בעוגה המקרא נותן את השמות
  if (s.legend && (isPie ? names.some(Boolean) : names.length > 1)) {
    const made = legend(names, colorsOf(s), w, 0, rule, size)
    bottom -= made.h
    body += `<g transform="translate(0 ${round(bottom)})">${made.body}</g>`
    bottom -= 4
  }
  const box = { x: pad, y: top, w: w - 2 * pad, h: Math.max(20, bottom - top) }
  return body + (isPie ? pie : plot)(s, box, rule, size)
}

/** כל הטקסט שבתרשים (לבחירת האותיות שנכתבות עם הציור) @param {any} s */
export const chartText = s => [s.title, ...s.labels, ...s.series.map(r => r.name), '0123456789.,-%…', 'אחר'].join(' ')
