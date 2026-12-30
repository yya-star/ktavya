// @ts-check
// רוחב עמודות בטבלה: לכל תא colwidth – מערך בפיקסלים, אחד לכל עמודה שהתא תופס (כמו ב־prosemirror-tables).
// עמודה שאין לה רוחב בשום תא – null (הדפדפן ו־Word מחלקים לבד).
import { TableGrid } from './tablegrid.js'

export const TWIPS_PER_PX = 15

/** הרוחב של כל עמודה בטבלה (לפי התא הראשון שמגדיר אותה), או null לעמודה בלי רוחב */
export const columnWidths = table => new TableGrid(table).widths

/** האם לכל העמודות יש רוחב */
export const allWidths = widths => widths.length > 0 && widths.every(w => w > 0)
