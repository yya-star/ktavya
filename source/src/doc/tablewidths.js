// רוחב עמודות בטבלה: לכל תא colwidth – מערך בפיקסלים, אחד לכל עמודה שהתא תופס (כמו ב־prosemirror-tables).
// עמודה שאין לה רוחב בשום תא – null (הדפדפן ו־Word מחלקים לבד).
export const TWIPS_PER_PX = 15

/** הרוחב של כל עמודה בטבלה (לפי התא הראשון שמגדיר אותה), או null לעמודה בלי רוחב */
export function columnWidths(table) {
  const widths = []
  table.forEach(row => {
    let col = 0
    row.forEach(cell => {
      const span = Math.max(1, cell.attrs.colspan || 1)
      for (let i = 0; i < span; i++) {
        const w = cell.attrs.colwidth?.[i]
        if (widths[col + i] == null) widths[col + i] = w > 0 ? w : null
      }
      col += span
    })
  })
  return widths
}

/** האם לכל העמודות יש רוחב */
export const allWidths = widths => widths.length > 0 && widths.every(w => w > 0)

/** מיקום העמודה הראשונה של כל תא בשורה */
export function cellColumns(row) {
  const out = []
  let col = 0
  row.forEach(cell => {
    out.push(col)
    col += Math.max(1, cell.attrs.colspan || 1)
  })
  return out
}
