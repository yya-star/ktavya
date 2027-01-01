// @ts-check
// טבלה של Word שאי אפשר להציג כטבלה רגילה בעורך (טבלה בתוך תא, שורות בהיסט, פקד תוכן סביב תאים).
// כל שורה נשמרת כמו שהיא כאובייקט משלה, וכולן בפסקה אחת: כך העימוד יכול לעבור עמוד בין השורות, ומחיקת שורה מוחקת רק אותה.
// grid הוא לתצוגה – הטקסט שלו הוא שורות ה־label, שורה לכל פסקה; grid.table הוא המפתח של מאפייני הטבלה.
import { TWIPS_PER_PX } from '../doc/tablewidths.js'

const all = (node, tag) => [...node.getElementsByTagNameNS('*', tag)]
const val = (node, tag, name = 'val') => {
  const found = all(node, tag)[0]
  return found && [...found.attributes].find(a => a.localName === name)?.value
}

/** האב הקרוב מהסוג הזה */
export function closest(node, tag) {
  let at = node.parentNode
  while (at && at.localName !== tag) at = at.parentNode
  return at
}

/** הטקסטים של כל פסקה, לפי הסדר; פסקה בלי טקסט נשארת ריקה */
export const rowTexts = part =>
  all(part, 'p').map(p => all(p, 't').filter(t => t.namespaceURI === p.namespaceURI && closest(t, 'p') === p))

const child = (node, tag) => node && [...node.children].find(n => n.localName === tag)

/** השורות שבחלק, בלי אלה של טבלה שבתוך תא @param {Element} part @param {Element | null} table */
export const rowsIn = (part, table) =>
  (part.localName === 'tr' ? [part] : all(part, 'tr')).filter(row => closest(row, 'tbl') === table)

// תאי השורה: [מספר הפסקאות, מספר העמודות, יש תמונה]
function rowCells(row) {
  const props = child(row, 'trPr')
  const skip = Number(props && val(props, 'gridBefore')) || 0
  const cells = all(row, 'tc')
    .filter(cell => closest(cell, 'tr') === row)
    .map(cell => {
      const props = child(cell, 'tcPr')
      const pictures = all(cell, 'blip').length + all(cell, 'imagedata').length
      return [all(cell, 'p').length, Math.max(1, Number(props && val(props, 'gridSpan')) || 1), pictures ? 1 : 0]
    })
  return skip ? [[0, skip, 0], ...cells] : cells
}

const width = row => row.reduce((sum, cell) => sum + cell[1], 0)

/** מאפייני הטבלה, ואחריהם כל שורה עם מה שצמוד לה (סימניות וכדומה) */
export function tableParts(table) {
  const head = [],
    parts = []
  let before = []
  for (const node of table.children) {
    if (node.localName === 'tblPr' || node.localName === 'tblGrid') head.push(node)
    else if (rowsIn(node, table).length) {
      parts.push([...before, node])
      before = []
    } else if (parts.length) parts.at(-1).push(node)
    else before.push(node)
  }
  const bidi = child(child(table, 'tblPr'), 'bidiVisual')
  const off = bidi && [...bidi.attributes].some(a => a.localName === 'val' && /^(0|false|off)$/.test(a.value))
  const cols = [...(child(table, 'tblGrid')?.children || [])].map(c => {
    const w = [...c.attributes].find(a => a.localName === 'w')?.value
    return Math.max(1, Math.round((Number(w) || 0) / TWIPS_PER_PX))
  })
  const rows = parts.map(nodes => nodes.flatMap(n => rowsIn(n, table)).map(rowCells))
  const count = Math.max(1, ...rows.flat().map(width))
  const shared = { rtl: !!bidi && !off, cols: cols.length === count ? cols : Array(count).fill(1) }
  return {
    head,
    parts: parts.map((nodes, i) => {
      const texts = nodes.flatMap(rowTexts)
      return {
        nodes,
        grid: { ...shared, rows: rows[i] },
        texts: texts.map(row => row.map(t => t.textContent)),
        label: texts.map(row => row.map(t => t.textContent.replace(/\n/g, ' ')).join('')).join('\n')
      }
    })
  }
}

// span ולא table: האובייקט יושב בתוך פסקה, ופסקה ב־HTML לא יכולה להכיל טבלה
export function tableRowDOM(node) {
  const { key, label, grid } = node.attrs
  const lines = label.split('\n')
  let line = 0
  const rows = grid.rows.map(row => {
    const cells = row.map(([paragraphs, span, picture]) => {
      const text = lines.slice(line, (line += paragraphs)).join('\n')
      const shown = picture ? (text.trim() ? text + '\n' : '') + '[תמונה]' : text
      return ['span', { class: 'wo-td', style: `grid-column:span ${span}` }, shown]
    })
    const rest = grid.cols.length - width(row)
    if (rest > 0) cells.push(['span', { class: 'wo-td', style: `grid-column:span ${rest}` }, ''])
    return ['span', { class: 'wo-tr' }, ...cells]
  })
  return [
    'span',
    {
      class: 'word-object wo-box wo-table',
      'data-word-object': key,
      contenteditable: 'false',
      dir: grid.rtl ? 'rtl' : 'ltr',
      title: 'שורה בטבלה שנשמרת כמו שהיא. לחיצה כפולה לעריכת הטקסט שלה',
      style: 'grid-template-columns:' + grid.cols.map(w => `minmax(0,${w}fr)`).join(' ')
    },
    ...rows
  ]
}
