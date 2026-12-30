// @ts-check
// אובייקט מצויר בחיבור: צורה, תיבת טקסט, כתב מעוצב או תרשים. האובייקט נשמר במאפיין shape של צומת תמונה,
// והתמונה (src) היא הציור שלו ב־SVG (objects/render.js). כאן ערכי ברירת המחדל ובדיקת הערכים.
import { SHAPES } from './geometry.js'
import { colorOf } from '../editor/picturefx.js'

export const KIND_NAMES = { shape: 'צורות', text: 'תיבת טקסט', art: 'כתב מעוצב', chart: 'תרשים' }
export const DASHES = ['solid', 'dash', 'dot']
export const ARTS = ['plain', 'outline', 'hollow', 'shadow', 'block', 'double']
export const WARPS = ['none', 'up', 'down', 'wave']
export const CHARTS = ['bar', 'line', 'pie']
export const MAX_SERIES = 6
export const MAX_POINTS = 24

const num = (v, min, max, or) => {
  const n = typeof v === 'number' ? v : parseFloat(v)
  return Number.isFinite(n) ? Math.round(Math.max(min, Math.min(max, n)) * 100) / 100 : or
}
const pick = (v, list, or) => (list.includes(v) ? v : or)
const text = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u0009\u000b-\u001f]/g, '').slice(0, max) : '')
const paint = (v, or) => (v === '' ? '' : colorOf(v, or))

/** אובייקט תקין מכל קלט (חיבור שנפתח, הדבקה, Word) @param {any} s @returns {Record<string, any>} */
export function cleanObject(s) {
  const kind = pick(s?.kind, Object.keys(KIND_NAMES), 'shape')
  const type = kind === 'shape' && Object.hasOwn(SHAPES, s?.type) ? s.type : 'rect'
  const [w, h] = { shape: SHAPES[type].size, text: [70, 20], art: [90, 22], chart: [110, 65] }[kind]
  const out = {
    kind,
    w: num(s?.w, 3, 500, w),
    h: num(s?.h, 2, 500, h),
    font: text(s?.font, 80).replace(/["\\;{}<>]/g, ''),
    size: num(s?.size, 4, 200, kind === 'art' ? 40 : kind === 'chart' ? 9 : 12),
    color: colorOf(s?.color, '#000000')
  }
  if (kind === 'chart') return { ...out, ...chartOf(s) }
  const box = {
    ...out,
    text: text(s?.text, 5000),
    bold: s?.bold === true,
    italic: s?.italic === true,
    stroke: paint(s?.stroke, kind === 'art' ? '#1f4e79' : '#2f5597'),
    sw: num(s?.sw, 0.25, 20, 1),
    fill: paint(s?.fill, kind === 'art' ? '#2f5597' : '')
  }
  if (kind === 'art') return { ...box, art: pick(s?.art, ARTS, 'plain'), warp: pick(s?.warp, WARPS, 'none') }
  return {
    ...box,
    type,
    dash: pick(s?.dash, DASHES, 'solid'),
    shadow: s?.shadow === true,
    align: pick(s?.align, ['right', 'center', 'left'], kind === 'text' ? 'right' : 'center'),
    valign: pick(s?.valign, ['top', 'middle', 'bottom'], kind === 'text' ? 'top' : 'middle'),
    pad: num(s?.pad, 0, 30, 2),
    grow: s?.grow === true
  }
}

function chartOf(s) {
  const labels = (Array.isArray(s?.labels) ? s.labels : ['']).slice(0, MAX_POINTS).map(x => text(String(x ?? ''), 60))
  const chart = pick(s?.chart, CHARTS, 'bar')
  const series = (Array.isArray(s?.series) ? s.series : []).slice(0, MAX_SERIES).map(x => ({
    name: text(String(x?.name ?? ''), 60),
    values: labels.map((_, i) => num(x?.values?.[i], -1e12, 1e12, null))
  }))
  return {
    chart,
    title: text(s?.title, 200),
    labels,
    series: series.length ? series : [{ name: '', values: labels.map(() => null) }],
    values: s?.values !== false,
    legend: s?.legend !== false,
    gray: s?.gray === true
  }
}

/** אובייקט חדש @param {string} kind @param {any} [more] */
export const newObject = (kind, more = {}) =>
  cleanObject({
    kind,
    ...{
      shape: { fill: '#dceaf7' },
      text: { stroke: '#7f7f7f', fill: '#ffffff', grow: true, text: 'הקלידו כאן את הטקסט' },
      art: { text: 'כתב מעוצב', bold: true, art: 'plain' },
      chart: {
        title: 'כותרת התרשים',
        labels: ['ניסן', 'אייר', 'סיון', 'תמוז'],
        series: [
          { name: 'סדרה א׳', values: [12, 19, 8, 15] },
          { name: 'סדרה ב׳', values: [7, 11, 14, 10] }
        ]
      }
    }[kind],
    ...more
  })
