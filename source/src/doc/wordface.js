// @ts-check
// המראה של סגנון טבלה שבא עם קובץ Word: רקע, צבע, הדגשה וקווים לכל אזור (כותרת, פסים, עמודות קצה). נשמר במאפיין face של הטבלה
// לתצוגה בלבד, והקובץ עצמו ממשיך להפנות לסגנון שלו. לכן גם שורה שנוספה או כותרת שכובתה נראות מיד כמו ב־Word

/** @typedef {{ fill?: string | null, ink?: string | null, bold?: boolean, borders?: Record<string, string | undefined> }} AreaFace
 * @typedef {{ parts: string[], rowBand: number, colBand: number, whole: AreaFace, areas: Record<string, AreaFace> }} WordFace */

/** @typedef {{ top: number, bottom: number, left: number, right: number }} Rect */

// האזורים שסגנון Word מעצב לחוד, מהכללי למסוים; כל אחד מחזיר את האזור שהתא שייך אליו, או null
/** @param {Set<string>} parts @param {{ width: number, height: number }} size @param {number} rowBand @param {number} colBand
 * @returns {[string, (cell: Rect) => Rect | null][]} */
export function regions(parts, { width, height }, rowBand, colBand) {
  const top = parts.has('header') ? 1 : 0,
    bottom = parts.has('total') ? height - 1 : height,
    left = parts.has('first') ? 1 : 0,
    right = parts.has('last') ? width - 1 : width
  const all = { top: 0, bottom: height, left: 0, right: width }
  const strip = (from, size, from0, to0, which) => {
    const index = Math.floor((from - from0) / size),
      start = from0 + index * size
    return from >= from0 && from < to0 && index % 2 === which ? [start, Math.min(to0, start + size)] : null
  }
  const rows = which => c => {
    const at = parts.has('rows') && strip(c.top, rowBand, top, bottom, which)
    return at ? { ...all, top: at[0], bottom: at[1] } : null
  }
  const cols = which => c => {
    const at = parts.has('cols') && strip(c.left, colBand, left, right, which)
    return at ? { ...all, left: at[0], right: at[1] } : null
  }
  const row = (part, from) => c => (parts.has(part) && c.top === from ? { ...all, top: from, bottom: from + 1 } : null)
  const column = (part, test, area) => c => (parts.has(part) && test(c) ? { ...all, ...area } : null)
  return [
    ['band1Vert', cols(0)],
    ['band2Vert', cols(1)],
    ['band1Horz', rows(0)],
    ['band2Horz', rows(1)],
    ['firstCol', column('first', c => c.left === 0, { right: 1 })],
    ['lastCol', column('last', c => c.right === width, { left: width - 1 })],
    ['firstRow', row('header', 0)],
    ['lastRow', row('total', height - 1)]
  ]
}

/** הקו של כל צד בתא, לפי קווים שנקבעו לאזור שלם @param {any} lines @param {any} area @param {any} cell */
export const inArea = (lines, area, cell) => ({
  top: cell.top === area.top ? lines.top : lines.h,
  start: cell.left === area.left ? lines.start : lines.v,
  bottom: cell.bottom === area.bottom ? lines.bottom : lines.h,
  end: cell.right === area.right ? lines.end : lines.v
})

/** המראה שהסגנון נותן לכל תא @param {WordFace} face @param {import('./tablegrid.js').TableGrid} grid
 * @returns {(cell: import('./tablegrid.js').GridCell) => AreaFace & { lines: Record<string, string> }} */
export function wordFace({ parts, rowBand, colBand, whole, areas }, grid) {
  const list = regions(new Set(parts), grid, rowBand, colBand).filter(([type]) => areas[type])
  return ({ row, col, rowspan, colspan }) => {
    const cell = { top: row, bottom: row + rowspan, left: col, right: col + colspan },
      out = { ...whole, lines: {} }
    for (const [type, areaOf] of list) {
      const area = areaOf(cell)
      if (!area) continue
      const { fill, ink, bold, borders } = areas[type]
      out.fill = fill || out.fill
      out.ink = ink || out.ink
      out.bold = bold ?? out.bold
      for (const [side, line] of Object.entries(borders ? inArea(borders, area, cell) : {}))
        if (line) out.lines[side] = line
    }
    return out
  }
}
