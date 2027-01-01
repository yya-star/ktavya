// @ts-check
// המראה של סגנון טבלה שבא עם קובץ Word: רקע, צבע, הדגשה וקווים לכל אזור (כותרת, פסים, עמודות קצה). נשמר במאפיין face של הטבלה
// לתצוגה בלבד, והקובץ עצמו ממשיך להפנות לסגנון שלו. לכן גם שורה שנוספה או כותרת שכובתה נראות מיד כמו ב־Word
import { regions } from '../io/docx/tableregions.js'

/** @typedef {{ fill?: string | null, ink?: string | null, bold?: boolean, borders?: Record<string, string | undefined> }} AreaFace
 * @typedef {{ parts: string[], rowBand: number, colBand: number, whole: AreaFace, areas: Record<string, AreaFace> }} WordFace */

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
