// @ts-check
// תרשים של Word → תרשים של רושם: עמודות, קווים או עוגה אחת, מהנתונים שנשמרו בתרשים עצמו. הכתיבה – chart.js.
import { MAX_POINTS, MAX_SERIES } from '../../objects/model.js'
import { colorsOf } from '../../objects/drawchart.js'

const kid = (node, name) => node && [...node.children].find(n => n.localName === name)
const kids = (node, name) => [...(node?.children || [])].filter(n => n.localName === name)
const deep = (node, ...path) => path.reduce((n, name) => kid(n, name), node)
const val = node => node?.getAttribute('val')
const on = node => !!node && !/^(0|false)$/.test(val(node) || '')

const KINDS = { barChart: 'bar', lineChart: 'line', pieChart: 'pie' }

/** הערכים לפי המקום שלהם; מה שחסר – null @param {Element | undefined} source c:cat, c:val או c:tx */
function pointsOf(source) {
  const cache = ['strRef', 'numRef']
    .map(ref => deep(source, ref, ref === 'strRef' ? 'strCache' : 'numCache'))
    .concat(['strLit', 'numLit'].map(name => kid(source, name)))
    .find(Boolean)
  const out = Array.from({ length: Math.min(500, Number(val(kid(cache, 'ptCount'))) || 0) }, () => null)
  for (const pt of kids(cache, 'pt')) {
    const i = Number(pt.getAttribute('idx'))
    if (i < out.length) out[i] = kid(pt, 'v')?.textContent ?? null
  }
  return out
}

const plain = node =>
  [...(node?.getElementsByTagNameNS('*', 'p') || [])]
    .map(p => [...p.getElementsByTagNameNS('*', 't')].map(t => t.textContent).join(''))
    .join('\n')

/**
 * @param {Element} root c:chartSpace @param {(fill: any) => string} colorOf @param {number} k
 * @returns {Record<string, any> | null} null – תרשים שאין לו מקבילה ברושם
 */
export function readChart(root, colorOf, k) {
  const chart = kid(root, 'chart'),
    plots = [...(kid(chart, 'plotArea')?.children || [])].filter(n => /Chart$/.test(n.localName)),
    plot = plots[0],
    kind = KINDS[/** @type {keyof typeof KINDS} */ (plot?.localName)],
    group = val(kid(plot, 'grouping')) || 'standard'
  if (!kind || plots.length > 1 || /stacked/i.test(group) || val(kid(plot, 'barDir')) === 'bar') return null
  const found = kids(plot, 'ser'),
    labels = pointsOf(kid(found[0], 'cat')),
    size = Math.max(labels.length, ...found.map(r => pointsOf(kid(r, 'val')).length))
  if (!found.length || !size || found.length > MAX_SERIES || size > MAX_POINTS) return null
  const series = (kind === 'pie' ? found.slice(0, 1) : found).map(r => ({
    name: pointsOf(kid(r, 'tx'))[0] || '',
    values: Array.from({ length: size }, (_, i) => {
      const v = pointsOf(kid(r, 'val'))[i]
      return v == null || v === '' ? null : Math.round(Number(v) * 100) / 100
    })
  }))
  const title = kid(chart, 'title'),
    words = plain(title),
    marks = kid(found[0], 'dLbls') || kid(plot, 'dLbls'),
    look = deep(kid(root, 'txPr'), 'p', 'pPr', 'defRPr'),
    font = kid(look, 'cs')?.getAttribute('typeface') || '',
    fill = kind === 'pie' ? deep(kids(found[0], 'dPt')[0], 'spPr') : kid(found[0], 'spPr'),
    first = colorOf(kid(kind === 'line' ? kid(fill, 'ln') : fill, 'solidFill'))
  return {
    kind: 'chart',
    chart: kind,
    // בלי כותרת משלו, תרשים של סדרה אחת מציג את שם הסדרה
    title: words || (title && series.length === 1 ? series[0].name : ''),
    labels: Array.from({ length: size }, (_, i) => labels[i] ?? ''),
    series,
    values: on(kid(marks, 'showVal')) || on(kid(marks, 'showPercent')),
    legend: !!kid(chart, 'legend'),
    gray: first === colorsOf({ gray: true })[0],
    ...(look?.getAttribute('sz') ? { size: Math.round(Number(look.getAttribute('sz')) / k) / 100 } : {}),
    ...(font && !font.startsWith('+') ? { font } : {}) // ‎+mn-cs – גופן של ערכת הנושא
  }
}
