// @ts-check
// תרשים של Word (c:chartSpace) מתרשים של רושם: עמודות, קווים או עוגה, מימין לשמאל, עם הצבעים והמספרים כמו בציור.
// הנתונים עצמם נמצאים גם בגיליון Excel מוטמע (workbook.js), וכך "עריכת נתונים" ב־Word פועלת. הקריאה – chartread.js.
import { colorsOf, DASHES } from '../../objects/drawchart.js'
import { FONT } from '../../objects/typeset.js'
import { X } from '../export/xmlesc.js'
import { solid } from './write.js'
import { cellRef } from './workbook.js'

export const C_NS = 'http://schemas.openxmlformats.org/drawingml/2006/chart'
const A = 'http://schemas.openxmlformats.org/drawingml/2006/main'
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const INK = '#1f1f1f'
const SOFT = '#595959'
const GRID = '#dedede'
const NO_LINE = '<a:ln><a:noFill/></a:ln>'
const line = (hex, w, dash = '') =>
  `<a:ln w="${w}" cap="rnd">${solid(hex)}${dash ? `<a:prstDash val="${dash}"/>` : ''}<a:round/></a:ln>`

/** עיצוב טקסט @param {any} s @param {number} size בנקודות @param {string} color @param {boolean} [bold] */
function letters(s, size, color, bold = false) {
  const font = X(s.font || FONT)
  return `sz="${Math.round(size * 100)}" b="${bold ? 1 : 0}">${solid(color)}<a:latin typeface="${font}"/><a:cs typeface="${font}"/>`
}
const textProps = (s, size, color) =>
  `<c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr rtl="1"><a:defRPr ${letters(s, size, color)}</a:defRPr></a:pPr><a:endParaRPr lang="he-IL"/></a:p></c:txPr>`

function titleXml(s, size) {
  if (!s.title) return '<c:autoTitleDeleted val="1"/>'
  const rows = s.title
    .split('\n')
    .map(
      row =>
        `<a:p><a:pPr rtl="1"><a:defRPr ${letters(s, size * 1.3, INK, true)}</a:defRPr></a:pPr><a:r><a:rPr lang="he-IL" ${letters(s, size * 1.3, INK, true)}</a:rPr><a:t>${X(row)}</a:t></a:r></a:p>`
    )
  return `<c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/>${rows.join('')}</c:rich></c:tx><c:overlay val="0"/></c:title><c:autoTitleDeleted val="0"/>`
}

const points = (values, xml) =>
  `<c:ptCount val="${values.length}"/>${values.map((v, i) => (v == null ? '' : `<c:pt idx="${i}"><c:v>${xml(v)}</c:v></c:pt>`)).join('')}`

/** הערכים שליד העמודות, הנקודות או הפרוסות */
function labelsXml(s, size, place) {
  const show = s.values ? 1 : 0,
    pie = s.chart === 'pie' ? 1 : 0
  const flags = `<c:showLegendKey val="0"/><c:showVal val="${pie ? 0 : show}"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="${pie ? show : 0}"/><c:showBubbleSize val="0"/>`
  return show
    ? `<c:dLbls><c:spPr><a:noFill/>${NO_LINE}</c:spPr>${textProps(s, size, INK)}<c:dLblPos val="${place}"/>${flags}</c:dLbls>`
    : `<c:dLbls>${flags}</c:dLbls>`
}

function seriesXml(s, r, i, size) {
  const colors = colorsOf(s),
    n = s.labels.length,
    color = colors[i % colors.length]
  const look = {
    bar: `<c:spPr>${solid(color)}${NO_LINE}</c:spPr><c:invertIfNegative val="0"/>`,
    line: `<c:spPr>${line(color, 19050, s.gray && DASHES[i] ? 'dash' : '')}</c:spPr><c:marker><c:symbol val="circle"/><c:size val="6"/><c:spPr>${solid(color)}${line('#ffffff', 9525)}</c:spPr></c:marker>`,
    pie: s.labels
      .map(
        (_, p) =>
          `<c:dPt><c:idx val="${p}"/><c:bubble3D val="0"/><c:spPr>${solid(colors[p % colors.length])}${line('#ffffff', 19050)}</c:spPr></c:dPt>`
      )
      .join('')
  }[s.chart]
  return (
    `<c:ser><c:idx val="${i}"/><c:order val="${i}"/><c:tx><c:strRef><c:f>Sheet1!${cellRef(i + 1, 0)}</c:f><c:strCache>${points([r.name], X)}</c:strCache></c:strRef></c:tx>` +
    `${look}${labelsXml(s, size, { bar: 'outEnd', line: 't', pie: 'ctr' }[s.chart])}` +
    `<c:cat><c:strRef><c:f>Sheet1!${cellRef(0, 1)}:${cellRef(0, n)}</c:f><c:strCache>${points(s.labels, X)}</c:strCache></c:strRef></c:cat>` +
    `<c:val><c:numRef><c:f>Sheet1!${cellRef(i + 1, 1)}:${cellRef(i + 1, n)}</c:f><c:numCache><c:formatCode>General</c:formatCode>${points(r.values, String)}</c:numCache></c:numRef></c:val>${s.chart === 'line' ? '<c:smooth val="0"/>' : ''}</c:ser>`
  )
}

function axesXml(s, size) {
  const ticks = '<c:majorTickMark val="none"/><c:minorTickMark val="none"/>'
  // הקטגוריות מתחילות מימין, ולכן ציר הערכים עומד בצד ימין
  return (
    `<c:catAx><c:axId val="111"/><c:scaling><c:orientation val="maxMin"/></c:scaling><c:delete val="0"/><c:axPos val="b"/><c:numFmt formatCode="General" sourceLinked="0"/>${ticks}<c:tickLblPos val="low"/><c:spPr>${line('#8c8c8c', 9525)}</c:spPr>${textProps(s, size, SOFT)}<c:crossAx val="222"/><c:crosses val="autoZero"/><c:auto val="0"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:noMultiLvlLbl val="1"/></c:catAx>` +
    `<c:valAx><c:axId val="222"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="r"/><c:majorGridlines><c:spPr>${line(GRID, 9525)}</c:spPr></c:majorGridlines><c:numFmt formatCode="#,##0.##" sourceLinked="0"/>${ticks}<c:tickLblPos val="nextTo"/><c:spPr>${NO_LINE}</c:spPr>${textProps(s, size, SOFT)}<c:crossAx val="111"/><c:crosses val="autoZero"/><c:crossBetween val="between"/></c:valAx>`
  )
}

function plotXml(s, size) {
  if (s.chart === 'pie')
    return `<c:pieChart><c:varyColors val="1"/>${seriesXml(s, s.series[0], 0, size)}<c:firstSliceAng val="0"/></c:pieChart>`
  const rows = s.series.map((r, i) => seriesXml(s, r, i, size)).join(''),
    axes = '<c:axId val="111"/><c:axId val="222"/>'
  return (
    (s.chart === 'bar'
      ? `<c:barChart><c:barDir val="col"/><c:grouping val="clustered"/><c:varyColors val="0"/>${rows}<c:gapWidth val="60"/>${axes}</c:barChart>`
      : `<c:lineChart><c:grouping val="standard"/><c:varyColors val="0"/>${rows}<c:marker val="1"/>${axes}</c:lineChart>`) +
    axesXml(s, size)
  )
}

/** @param {any} s אובייקט תקין מסוג chart @param {number} k היחס בין הגודל בחיבור לגודל שבהגדרה @param {string} [book] הקשר לגיליון הנתונים */
export function chartXml(s, k, book = '') {
  const size = s.size * k,
    named = s.chart === 'pie' ? s.labels.some(Boolean) : s.series.length > 1,
    legend =
      s.legend && named
        ? `<c:legend><c:legendPos val="b"/><c:overlay val="0"/>${textProps(s, size, INK)}</c:legend>`
        : ''
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><c:chartSpace xmlns:c="${C_NS}" xmlns:a="${A}" xmlns:r="${R}"><c:date1904 val="0"/><c:roundedCorners val="0"/><c:chart>${titleXml(s, size)}<c:plotArea><c:layout/>${plotXml(s, size)}</c:plotArea>${legend}<c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart><c:spPr>${solid('#ffffff')}${NO_LINE}</c:spPr>${textProps(s, size, INK)}${book ? `<c:externalData r:id="${book}"><c:autoUpdate val="0"/></c:externalData>` : ''}</c:chartSpace>`
}
