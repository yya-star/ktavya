import { tableHeaderCount } from '../../doc/tableheaders.js'
import { columnWidths, allWidths, TWIPS_PER_PX } from '../../doc/tablewidths.js'
// Shared table construction for new documents and new tables in Word mode.
// Read-back of imported tables keeps the original property fragments.
// הקווים שיש בכל צורת גבולות (data-borders בעורך)
const BORDER_SIDES = {
  all: ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'],
  outer: ['top', 'left', 'bottom', 'right'],
  inner: ['insideH', 'insideV'],
  horiz: ['top', 'bottom', 'insideH'],
  none: []
}
const tableBorders = kind =>
  '<w:tblBorders>' +
  ['top', 'left', 'bottom', 'right', 'insideH', 'insideV']
    .map(side =>
      (BORDER_SIDES[kind] || BORDER_SIDES.all).includes(side)
        ? `<w:${side} w:val="single" w:sz="4" w:space="0" w:color="888888"/>`
        : `<w:${side} w:val="nil"/>`
    )
    .join('') +
  '</w:tblBorders>'
// בטבלה מימין לשמאל (bidiVisual) start הוא ימין
const tableJc = align => (align === 'center' || align === 'end' ? `<w:jc w:val="${align}"/>` : '')
const VALIGN = { middle: 'center', bottom: 'bottom' }
const cellVAlign = valign => (VALIGN[valign] ? `<w:vAlign w:val="${VALIGN[valign]}"/>` : '')

function color(value) {
  const hex = /^#([a-f\d]{6})$/i.exec(value || '')
  if (hex) return hex[1].toUpperCase()
  const rgb = /^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/i.exec(value || '')
  return rgb && rgb.slice(1).every(c => +c <= 255)
    ? rgb
        .slice(1)
        .map(c => Number(c).toString(16).padStart(2, '0'))
        .join('')
        .toUpperCase()
    : null
}
const shading = fill => (fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${fill}"/>` : '')
const span = cell => Math.max(1, cell.attrs.colspan || 1)
const size = row => row.content.content.reduce((sum, cell) => sum + span(cell), 0)

// עמודות ברוחב שנקבע בעורך – רוחב קבוע ב־Word (בלי התאמה אוטומטית לתוכן); בלי רוחב – כל הרוחב, עמודות שוות
function newTable(columns, widths, attrs) {
  const count = Math.max(1, columns)
  const borders = tableBorders(attrs.borders)
  const jc = tableJc(attrs.align)
  if (widths.length === count && allWidths(widths)) {
    const tw = widths.map(w => Math.round(w * TWIPS_PER_PX))
    const grid = tw.map(w => `<w:gridCol w:w="${w}"/>`).join('')
    const total = tw.reduce((a, b) => a + b, 0)
    return `<w:tblPr><w:bidiVisual/><w:tblW w:w="${total}" w:type="dxa"/>${jc}${borders}<w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>${grid}</w:tblGrid>`
  }
  const grid = `<w:gridCol w:w="${Math.round(9000 / count)}"/>`.repeat(count)
  return `<w:tblPr><w:bidiVisual/><w:tblW w:w="5000" w:type="pct"/>${jc}${borders}</w:tblPr><w:tblGrid>${grid}</w:tblGrid>`
}

// Only the direct child is edited. Never rewrite a historical tracked-change
// snapshot, and preserve theme/border metadata when the displayed value is unchanged.
function property(xml, container, tag, value, following) {
  if (!xml) return value ? `<w:${container}>${value}</w:${container}>` : ''
  const index = xml.indexOf('<w:' + container + 'Change')
  const head = index < 0 ? xml : xml.slice(0, index)
  const tail = xml.slice(head.length)
  const pattern = new RegExp('<w:' + tag + '\\b[^>]*?(?:/>|>[\\s\\S]*?</w:' + tag + '>)')
  if (pattern.test(head)) return head.replace(pattern, value) + tail
  if (!value) return xml
  if (/^<w:\w+\b[^>]*\/>$/.test(xml)) return xml.slice(0, -2) + '>' + value + '</w:' + container + '>'
  const pos = head.search(new RegExp('<w:(?:' + following + ')\\b|</w:' + container + '>'))
  if (pos < 0 && !tail) throw Error('לא ניתן לשנות את עיצוב הטבלה במבנה Word זה.')
  return pos < 0 ? head + value + tail : head.slice(0, pos) + value + head.slice(pos) + tail
}

function rowProperties(repeated, original) {
  if (!original) return '<w:trPr><w:cantSplit/>' + (repeated ? '<w:tblHeader/>' : '') + '</w:trPr>'
  const wasHeader = original.header ?? /<w:tblHeader\b(?![^>]*w:val="(?:0|false|off)")/.test(original.trPr)
  if (wasHeader === repeated) return original.trPr
  return property(
    original.trPr,
    'trPr',
    'tblHeader',
    repeated ? '<w:tblHeader/>' : '',
    'tblCellSpacing|jc|hidden|ins|del'
  )
}

function cellProperties(cell, original, index, continuation) {
  const fill = color(cell.attrs.background)
  if (original) {
    let xml = original.cells[index]
    // Word suppresses text inside a continuation cell. Only reopen a merge
    // when the author actually entered content in that cell.
    if (xml && xml.includes('vMerge') && (cell.childCount > 1 || cell.firstChild?.content.size)) {
      const direct = xml.split('<w:tcPrChange', 1)[0].match(/<w:vMerge\b[^>]*>/)?.[0]
      if (direct && !/w:val="restart"/.test(direct))
        xml = property(xml, 'tcPr', 'vMerge', '<w:vMerge w:val="restart"/>', '')
    }
    const prior = original.fills?.[index]
    if (!((!original.fills && !fill) || color(prior) === fill))
      xml = property(
        xml,
        'tcPr',
        'shd',
        shading(fill),
        'noWrap|tcMar|textDirection|tcFitText|vAlign|hideMark|cellIns|cellDel|cellMerge'
      )
    if ((original.valigns?.[index] ?? null) !== (cell.attrs.valign ?? null))
      xml = property(xml, 'tcPr', 'vAlign', cellVAlign(cell.attrs.valign), 'hideMark|headers|cellIns|cellDel|cellMerge')
    return xml
  }
  const own = cell.attrs.colwidth
  const width =
    own?.length && own.every(w => w > 0)
      ? `<w:tcW w:w="${Math.round(own.reduce((a, b) => a + b, 0) * TWIPS_PER_PX)}" w:type="dxa"/>`
      : ''
  const wide = span(cell) > 1 ? `<w:gridSpan w:val="${span(cell)}"/>` : ''
  const merge = continuation ? '<w:vMerge/>' : cell.attrs.rowspan > 1 ? '<w:vMerge w:val="restart"/>' : ''
  return '<w:tcPr>' + width + wide + merge + shading(fill) + cellVAlign(cell.attrs.valign) + '</w:tcPr>'
}

// טבלה שיובאה מ־Word: נשארת כמו שהייתה, חוץ ממה שהמשתמש שינה ברושם (גבולות, יישור)
function originalTable(original, attrs) {
  const at = original.pre.indexOf('<w:tblGrid')
  let pr = at < 0 ? original.pre : original.pre.slice(0, at)
  const grid = at < 0 ? '' : original.pre.slice(at)
  if (!/^<w:tblPr/.test(pr)) return original.pre
  if (attrs.borders)
    pr = property(
      pr,
      'tblPr',
      'tblBorders',
      tableBorders(attrs.borders),
      'shd|tblLayout|tblCellMar|tblLook|tblCaption|tblDescription'
    )
  if ((attrs.align ?? null) !== (original.align ?? null))
    pr = property(
      pr,
      'tblPr',
      'jc',
      tableJc(attrs.align),
      'tblCellSpacing|tblInd|tblBorders|shd|tblLayout|tblCellMar|tblLook|tblCaption|tblDescription'
    )
  return pr + grid
}

export function writeTable(table, block, original = null) {
  let xml =
    '<w:tbl>' +
    (original
      ? originalTable(original, table.attrs)
      : newTable(Math.max(...table.content.content.map(size)), columnWidths(table), table.attrs))
  // ProseMirror omits cells covered by a rowspan. Word requires an empty
  // continuation cell in the same grid position on every subsequent row.
  const spans = new Map()
  const headings = tableHeaderCount(table)
  table.forEach((row, _, r) => {
    const style = original?.rows[r]
    xml +=
      '<w:tr>' + rowProperties(r < headings || !!(style?.header && row.firstChild?.type.name === 'table_header'), style)
    let column = 0
    function continuations() {
      while (spans.has(column)) {
        const entry = spans.get(column)
        xml += '<w:tc>' + cellProperties(entry.cell, null, 0, true) + '<w:p/></w:tc>'
        if (--entry.remaining === 0) spans.delete(column)
        column += span(entry.cell)
      }
    }
    row.forEach((cell, __, i) => {
      continuations()
      let inner = ''
      cell.forEach(p => {
        inner += block(p)
      })
      // תא ב־Word חייב להסתיים בפסקה
      if (inner.endsWith('</w:tbl>')) inner += '<w:p/>'
      xml += '<w:tc>' + cellProperties(cell, style, i, false) + (inner || '<w:p/>') + '</w:tc>'
      if (!style && cell.attrs.rowspan > 1) spans.set(column, { cell, remaining: cell.attrs.rowspan - 1 })
      column += span(cell)
    })
    continuations()
    xml += '</w:tr>'
  })
  return xml + '</w:tbl>'
}
