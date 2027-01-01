// @ts-check
// אחרי שנקראו הקווים של כל תא בטבלת Word: מה ששווה לסגנון הטבלה או לצורת הגבולות שלה יורד מהתאים
import { cleanEdges, SIDES } from '../../doc/tableedges.js'
import { kindLines, SHAPE_KINDS, tableFaces } from '../../doc/tableface.js'
import { TableGrid } from '../../doc/tablegrid.js'

const mapCells = (table, change) =>
  table.content.content.map(row => row.type.create(row.attrs, row.content.content.map(change)))

// סגנון של רושם: המראה שהוא נותן לכל תא. בלי סגנון: צורת הגבולות שהכי מעט תאים שונים ממנה
function baseOf(table, grid, declared, differs) {
  if (table.attrs.look) {
    const bare = table.type.create(
        { ...table.attrs, borders: declared },
        mapCells(table, cell => cell.type.create({ ...cell.attrs, edges: null }, cell.content))
      ),
      bareGrid = new TableGrid(bare),
      faces = tableFaces(bare, bareGrid)
    return { borders: declared, faces: bareGrid.cells.map(cell => faces?.get(cell)) }
  }
  const tried = [...new Set([declared || 'all', ...SHAPE_KINDS])].map(kind => {
    const faces = grid.cells.map(cell => ({ lines: kindLines(grid, cell, kind) }))
    return {
      borders: kind === 'all' ? null : kind,
      faces,
      count: faces.reduce((n, face, i) => n + differs(i, face).length, 0)
    }
  })
  return tried.reduce((best, next) => (next.count < best.count ? next : best))
}

/** @param {any} table לכל תא יש edges עם קו לכל צד
 * @param {{ declared: string | null, native: boolean }} look declared – צורת הגבולות שכתובה בטבלה עצמה; native – בתאים
 * כתוב רק מה ששונה מהסגנון (tablelook.js)
 * @param {boolean} asIs הטקסט נשאר כמו בקובץ (מסמך תאימות: פסקה שלא נערכה נכתבת חזרה כמו במקור) */
export function lean(table, { declared, native }, asIs) {
  const grid = new TableGrid(table)
  const differs = (i, face) =>
    SIDES.filter(side => {
      const line = grid.cells[i].node.attrs.edges?.[side]
      return line !== face.lines[side] && !(native && !line)
    })
  const { borders, faces } = baseOf(table, grid, declared, differs)
  const cells = new Map(
    grid.cells.map(({ node }, i) => {
      const { background } = node.attrs,
        edges = node.attrs.edges || {},
        face = faces[i],
        own = differs(i, face).map(side => [side, edges[side]])
      const attrs = {
        ...node.attrs,
        edges: cleanEdges({ ...Object.fromEntries(own), down: edges.down, up: edges.up }),
        background:
          native && (!background || (background === 'transparent' && !face.fill)) ? null : fillOf(background, face.fill)
      }
      return [
        node,
        node.type.create(
          attrs,
          node.content.content.map(p => (asIs ? p : unInked(p, face)))
        )
      ]
    })
  )
  return table.type.create(
    { ...table.attrs, borders },
    mapCells(table, cell => cells.get(cell))
  )
}

// תא בלי רקע במקום שהסגנון צובע הוא תא שהמשתמש ניקה
const fillOf = (own, look) => (look && !own ? 'transparent' : own?.toLowerCase() === look ? null : own)

// האותיות של סגנון הטבלה נכתבות ב־Word בכל תא, וכאן הן חוזרות להיות של הסגנון
function unInked(paragraph, { ink, bold }) {
  if (!ink && !bold) return paragraph
  const mine = m =>
    (bold && m.type.name === 'bold') || (ink && m.type.name === 'color' && m.attrs.color.toLowerCase() === ink)
  const content = paragraph.content.content.map(n => (n.isText ? n.mark(n.marks.filter(m => !mine(m))) : n))
  return paragraph.type.create(paragraph.attrs, content, paragraph.marks)
}
