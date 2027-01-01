// @ts-check
// טבלאות של הקובץ הישן: ההגדרות של כל שורה כתובות בסימן שבסופה
import { border, shade } from './look.js'

const SIDES = ['top', 'left', 'bottom', 'right'],
  ALL = [...SIDES, 'insideH', 'insideV']
const FLOW = { 1: 'tbRl', 3: 'btLr' }

/** @param {import('./sprm.js').Sprm[]} list */
export function rowLook(list) {
  /** @type {any} */
  const o = { edges: [], cells: [], lines: [], gap: 108 }
  const shades = (arg, first) => {
    for (let i = 0; (i + 1) * 10 <= arg.length; i++) if (o.cells[first + i]) o.cells[first + i].shd = shade(arg, i * 10)
  }
  const sides = (from, to, which, make) => {
    for (let c = from; c < Math.min(to, o.cells.length); c++)
      for (let k = 0; k < 4; k++) if (which & (1 << k)) o.cells[c].lines[k] = make(SIDES[k])
  }
  for (const { op, arg } of list) {
    switch (op) {
      case 0xd608: {
        const n = Math.min(arg.u8(0), 63)
        o.edges = Array.from({ length: n + 1 }, (_, i) => arg.i16(1 + i * 2))
        o.cells = Array.from({ length: n }, (_, i) => {
          const at = 1 + (n + 1) * 2 + i * 20,
            bits = arg.has(at, 2) ? arg.u16(at) : 0
          return {
            merged: !!(bits & 2),
            flow: (bits >> 2) & 7,
            down: (bits >> 5) & 3,
            align: (bits >> 7) & 3,
            lines: SIDES.map((side, k) => (arg.has(at + 4 + k * 4, 4) ? border(side, arg, at + 4 + k * 4, true) : ''))
          }
        })
        break
      }
      case 0xd605:
        o.lines = ALL.map((side, i) => border(side, arg, i * 4, true))
        break
      case 0xd613:
        o.lines = ALL.map((side, i) => border(side, arg, i * 8))
        break
      case 0xd620:
        sides(arg.u8(0), arg.u8(1), arg.u8(2), side => border(side, arg, 3, true))
        break
      case 0xd62f:
        sides(arg.u8(0), arg.u8(1), arg.u8(2), side => border(side, arg, 3))
        break
      case 0xd609:
        o.cells.forEach((cell, i) => arg.has(i * 2, 2) && (cell.shd ||= shade(arg, i * 2, true)))
        break
      case 0xd612:
        shades(arg, 0)
        break
      case 0xd616:
        shades(arg, 22)
        break
      case 0xd60c:
        shades(arg, 44)
        break
      case 0xd62b:
        if (o.cells[arg.u8(0)]) o.cells[arg.u8(0)].down = arg.u8(1)
        break
      case 0xd62c:
        for (let i = arg.u8(0); i < arg.u8(1); i++) if (o.cells[i]) o.cells[i].align = arg.u8(2)
        break
      case 0x7623:
        for (let i = arg.u8(0); i < Math.min(arg.u8(1), o.cells.length); i++) {
          const change = arg.u16(2) - (o.edges[i + 1] - o.edges[i])
          for (let k = i + 1; k < o.edges.length; k++) o.edges[k] += change
        }
        break
      case 0x5624:
        for (let i = arg.u8(0) + 1; i < arg.u8(1); i++) if (o.cells[i]) o.cells[i].merged = true
        break
      case 0x5625:
        for (let i = arg.u8(0); i < arg.u8(1); i++) if (o.cells[i]) o.cells[i].merged = false
        break
      case 0x5400:
      case 0x548a:
        o.jc = arg.u16(0)
        break
      case 0x9601: {
        const move = arg.i16(0) - ((o.edges[0] || 0) + o.gap)
        o.edges = o.edges.map(x => x + move)
        break
      }
      case 0x9602:
        o.gap = arg.i16(0)
        break
      case 0x9407:
        o.height = arg.i16(0)
        break
      case 0x3403:
      case 0x3466:
        o.whole = !!arg.u8(0)
        break
      case 0x3404:
        o.head = !!arg.u8(0)
        break
      case 0x560b:
      case 0x5664:
        o.bidi = !!arg.u16(0)
        break
    }
  }
  return o
}

/** @param {{ look: any, cells: string[], list?: any[] }[]} rows התוכן של כל תא, כפסקאות @returns {string} */
export function tableXml(rows) {
  for (const row of rows) {
    const { look, cells } = row
    // שורה בלי הגדרות, או שמספר התאים שלה שונה: רוחב שווה לתאים
    if (look.cells.length < cells.length || look.edges.some((x, i) => i && x < look.edges[i - 1])) {
      const width = Math.round(9000 / cells.length)
      look.edges = cells.map((_, i) => i * width).concat(cells.length * width)
      look.cells = cells.map((_, i) => look.cells[i] || { lines: [], down: 0 })
    }
    row.list = []
    cells.forEach((content, i) => {
      const before = row.list.at(-1)
      if (look.cells[i].merged && before) {
        before.to = look.edges[i + 1]
        if (/<w:(t|drawing|footnoteReference)\b/.test(content)) before.content += content
      } else row.list.push({ ...look.cells[i], from: look.edges[i], to: look.edges[i + 1], content })
    })
  }
  const grid = [...new Set(rows.flatMap(r => r.list.flatMap(c => [c.from, c.to])))].sort((a, b) => a - b)
  const first = rows[0].look,
    column = new Map(grid.map((x, i) => [x, i]))
  const body = rows.map(({ look, list }) => {
    const before = column.get(list[0]?.from) || 0,
      after = grid.length - 1 - (column.get(list.at(-1)?.to) ?? grid.length - 1)
    return (
      '<w:tr><w:trPr>' +
      (before ? `<w:gridBefore w:val="${before}"/>` : '') +
      (after ? `<w:gridAfter w:val="${after}"/>` : '') +
      (look.whole ? '<w:cantSplit/>' : '') +
      (look.height
        ? `<w:trHeight w:val="${Math.abs(look.height)}" w:hRule="${look.height < 0 ? 'exact' : 'atLeast'}"/>`
        : '') +
      (look.head ? '<w:tblHeader/>' : '') +
      '</w:trPr>' +
      list
        .map(c => {
          const span = column.get(c.to) - column.get(c.from),
            lines = [c.lines[0], c.lines[1], c.lines[2], c.lines[3]].filter(Boolean).join('')
          return (
            `<w:tc><w:tcPr><w:tcW w:w="${c.to - c.from}" w:type="dxa"/>` +
            (span > 1 ? `<w:gridSpan w:val="${span}"/>` : '') +
            (c.down & 1 ? `<w:vMerge${c.down === 3 ? ' w:val="restart"' : ''}/>` : '') +
            (lines && `<w:tcBorders>${lines}</w:tcBorders>`) +
            (c.shd || '') +
            (FLOW[c.flow] ? `<w:textDirection w:val="${FLOW[c.flow]}"/>` : '') +
            (c.align ? `<w:vAlign w:val="${c.align === 1 ? 'center' : 'bottom'}"/>` : '') +
            `</w:tcPr>${c.content || '<w:p/>'}</w:tc>`
          )
        })
        .join('') +
      '</w:tr>'
    )
  })
  const lines = first.lines.filter(Boolean).join('')
  return (
    '<w:tbl><w:tblPr>' +
    (first.bidi ? '<w:bidiVisual/>' : '') +
    `<w:tblW w:w="${grid.at(-1) - grid[0]}" w:type="dxa"/>` +
    (first.jc ? `<w:jc w:val="${first.jc === 1 ? 'center' : 'right'}"/>` : '') +
    (first.jc ? '' : `<w:tblInd w:w="${grid[0] + first.gap}" w:type="dxa"/>`) +
    (lines && `<w:tblBorders>${lines}</w:tblBorders>`) +
    `<w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="${Math.max(0, first.gap)}" w:type="dxa"/><w:right w:w="${Math.max(0, first.gap)}" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>` +
    grid
      .slice(1)
      .map((x, i) => `<w:gridCol w:w="${x - grid[i]}"/>`)
      .join('') +
    '</w:tblGrid>' +
    body.join('') +
    '</w:tbl>'
  )
}
