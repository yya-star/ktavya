// @ts-check
// המאפיינים המקוריים של כל תא, שורה וטבלה ב־Word, גם אחרי שהמבנה השתנה: שורות ועמודות שנוספו, נמחקו או עברו, ותאים
// שמוזגו או פוצלו. כל תא מזוהה לפי הפסקאות שבו, כי המזהים שלהן נשארים גם כשהתא עצמו עבר. תא חדש מקבל את המאפיינים של
// התא שהיה במקום הקרוב אליו.
import { TableGrid } from '../../doc/tablegrid.js'
import { allWidths, TWIPS_PER_PX } from '../../doc/tablewidths.js'
import { patchCellWidth } from '../../io/export/docxtablesize.js'
import { elementAt, elementText } from '../../io/docx/xmltext.js'
import { property } from '../../io/export/docxprops.js'

/** @typedef {{ r: number, i: number, col: number, colspan: number, rowspan: number }} Spot תא בטבלה המקורית
 * @typedef {{ cells: Spot[][], map: Spot[][], width: number }} Layout
 * @typedef {{ table: any, r: number, i: number }} Hit */

const own = tcPr => (tcPr || '').split('<w:tcPrChange', 1)[0]
/** המאפיינים בלי השינויים במעקב שלהם: תא חדש לא יורש אותם */
const plain = tcPr => {
  const now = own(tcPr)
  return now.length === (tcPr || '').length ? now : now + '</w:tcPr>'
}
const spanOf = tcPr => Math.max(1, Number(/<w:gridSpan\b[^>]*w:val="(\d+)"/.exec(own(tcPr))?.[1]) || 1)

/** @param {Record<string, any>} tables @returns {Map<string, Hit>} */
function indexCells(tables) {
  const byParagraph = new Map()
  for (const table of Object.values(tables))
    table.rows.forEach((row, r) =>
      row.ids?.forEach((ids, i) => {
        for (const id of ids) if (id) byParagraph.set(id, { table, r, i })
      })
    )
  return byParagraph
}

const layouts = new WeakMap()
/** איזה תא תופס כל משבצת בטבלה המקורית. conts – תאי ההמשך של מיזוג לגובה, לפי העמודה שלהם
 * @param {any} source @returns {Layout} */
function layoutOf(source) {
  let made = layouts.get(source)
  if (made) return made
  /** @type {Spot[][]} */
  const map = []
  const cells = source.rows.map((row, r) => {
    const line = (map[r] = /** @type {Spot[]} */ ([])),
      list = []
    const put = spot => {
      for (let k = 0; k < spot.colspan; k++) line.push(spot)
    }
    const joined = () => {
      while (row.conts?.[line.length]) {
        const above = map[r - 1][line.length]
        above.rowspan++
        put(above)
      }
    }
    row.cells.forEach((tcPr, i) => {
      joined()
      const spot = { r, i, col: line.length, colspan: spanOf(tcPr), rowspan: 1 }
      list.push(spot)
      put(spot)
    })
    joined()
    return list
  })
  made = { cells, map, width: Math.max(...map.map(line => line.length)) }
  layouts.set(source, made)
  return made
}

/** לכל מקום בלי מקור – המקור של המקום הקרוב אליו @param {number[]} indices @returns {number[]} */
const filled = indices =>
  Array.from(indices, (_, index) => {
    for (let d = 0; d < indices.length; d++) {
      const candidate = indices[index + d] ?? indices[index - d]
      if (candidate != null) return candidate
    }
    return index
  })

/** @param {string} pre @param {string} grid */
function withGrid(pre, grid) {
  const at = elementAt(pre, 'w:tblGrid')
  return at ? pre.slice(0, at.start) + grid + pre.slice(at.end) : pre
}
const COLUMN = /<w:gridCol\b[^>]*(?:\/>|>[\s\S]*?<\/w:gridCol>)/g
const sum = list => list.reduce((a, b) => a + b, 0)

/** העמודות אחרי השינוי, ב־twips. כשאין לטבלה רוחב לעמודות הן שוות, כמו שהן מוצגות
 * @param {any} source @param {TableGrid} grid @param {number[]} columns @returns {number[]} */
function gridWidths(source, grid, columns) {
  if (allWidths(grid.widths)) return grid.widths.map(w => Math.round(Number(w) * TWIPS_PER_PX))
  // בלי העמודות הקודמות שבשינוי במעקב (tblGridChange)
  const now = elementText(source.pre, 'w:tblGrid').split('<w:tblGridChange', 1)[0],
    old = (now.match(COLUMN) || []).map(c => Number(/w:w="(\d+)"/.exec(c)?.[1]) || 0)
  if (source.fit === 'contents' || old.length === columns.length)
    return columns.map(c => old[c] || Math.round(sum(old) / (old.length || 1)))
  return columns.map(() => Math.round(sum(old) / columns.length))
}

const JOIN = { first: '<w:vMerge w:val="restart"/>', next: '<w:vMerge/>', none: '' }
const AFTER_MERGE =
  'tcBorders|shd|noWrap|tcMar|textDirection|tcFitText|vAlign|hideMark|headers|cellIns|cellDel|cellMerge'

/** @param {string} tcPr @param {number} colspan @param {keyof typeof JOIN} join @param {string} width */
function reshape(tcPr, colspan, join, width) {
  const wide = colspan > 1 ? `<w:gridSpan w:val="${colspan}"/>` : ''
  let xml = property(tcPr, 'tcPr', 'gridSpan', wide, 'hMerge|vMerge|' + AFTER_MERGE)
  xml = property(xml, 'tcPr', 'vMerge', JOIN[join], AFTER_MERGE)
  return width ? patchCellWidth(xml, width) : xml
}

const LISTS = ['fills', 'valigns', 'edges', 'pads', 'turns']

/** הטבלה המקורית במבנה החדש @param {any} source @param {any} node @param {TableGrid} grid
 * @param {(Hit | undefined)[]} hits המקור של כל תא ב־grid.cells */
function rebuild(source, node, grid, hits) {
  const layout = layoutOf(source),
    rows = /** @type {number[]} */ (new Array(grid.height)),
    columns = /** @type {number[]} */ (new Array(grid.width))
  // קודם תאים ברוחב שהיה להם, ואחריהם אלה שמוזגו או פוצלו
  for (const exact of [true, false])
    grid.cells.forEach((cell, n) => {
      const hit = hits[n]
      if (hit?.table !== source) return
      const spot = layout.cells[hit.r][hit.i]
      if ((spot.colspan === cell.colspan) !== exact) return
      rows[cell.row] ??= spot.r
      for (let k = 0; k < (exact ? spot.colspan : 1); k++) columns[cell.col + k] ??= spot.col + k
    })
  const fromRow = filled(rows),
    fromColumn = filled(columns),
    widths = gridWidths(source, grid, fromColumn),
    total = sum(widths)
  const made = fromRow.map(r => ({
    exceptions: source.rows[r].exceptions,
    trPr: source.rows[r].trPr,
    tc: source.rows[r].tc,
    header: source.rows[r].header,
    size: source.rows[r].size,
    cells: /** @type {string[]} */ ([]),
    conts: /** @type {Record<number, { xml: string, tcPr: string }>} */ ({}),
    .../** @type {Record<string, any[]>} */ (Object.fromEntries(LISTS.map(key => [key, []])))
  }))
  const order = grid.cells.map((cell, n) => ({ cell, hit: hits[n] })).sort((a, b) => a.cell.col - b.cell.col)
  for (const { cell, hit } of order) {
    const from = hit?.table || source,
      at = layoutOf(from),
      spot = hit ? at.cells[hit.r][hit.i] : at.map[fromRow[cell.row]][fromColumn[cell.col]],
      old = from.rows[spot.r],
      tcPr = hit ? old.cells[spot.i] : plain(old.cells[spot.i]),
      wide = sum(widths.slice(cell.col, cell.col + cell.colspan)),
      unit = /<w:tcW\b[^>]*w:type="(\w+)"/.exec(own(tcPr))?.[1]
    const width =
      unit === 'pct'
        ? `<w:tcW w:w="${Math.round((wide * 5000) / total)}" w:type="pct"/>`
        : unit === 'dxa'
          ? `<w:tcW w:w="${wide}" w:type="dxa"/>`
          : ''
    const row = made[cell.row]
    row.cells.push(reshape(tcPr, cell.colspan, cell.rowspan > 1 ? 'first' : 'none', width))
    for (const key of LISTS) row[key].push(old[key]?.[spot.i] ?? null)
    for (let r = cell.row + 1; r < cell.row + cell.rowspan; r++) {
      const kept = from.rows[fromRow[r]]?.conts?.[spot.col],
        next = reshape(kept?.tcPr || plain(tcPr), cell.colspan, 'next', width)
      made[r].conts[cell.col] = {
        tcPr: next,
        xml: kept ? kept.xml.replace(kept.tcPr, () => next) : `<w:tc>${next}<w:p/></w:tc>`
      }
    }
  }
  return {
    ...source,
    rebuilt: true,
    pre: withGrid(source.pre, `<w:tblGrid>${widths.map(w => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>`),
    widths: source.widths && fromColumn.map(c => source.widths[c]),
    rows: made
  }
}

export function tableFormats(tables = {}) {
  const index = indexCells(tables)
  /** @param {any} node @returns {any} מה שנקרא מהקובץ, מסודר לפי התאים של node; null – טבלה חדשה */
  return node => {
    const grid = new TableGrid(node)
    const hits = grid.cells.map(cell => {
      for (const p of cell.node.content.content) if (index.has(p.attrs.id)) return index.get(p.attrs.id)
      return undefined
    })
    const source = tables[node.firstChild.firstChild.firstChild?.attrs.id] || hits.find(hit => hit)?.table
    if (!source) return null
    const { cells } = layoutOf(source)
    const places = grid.rows.map(() => 0)
    const same =
      cells.length === node.childCount &&
      cells.every((row, r) => row.length === node.child(r).childCount) &&
      grid.cells.every((cell, n) => {
        const i = places[cell.row]++,
          hit = hits[n],
          spot = cells[cell.row][i]
        if (spot.colspan !== cell.colspan || spot.rowspan !== cell.rowspan) return false
        return !hit || (hit.table === source && hit.r === cell.row && hit.i === i)
      })
    if (same) return source
    // בטיוטה של גרסה קודמת, ובתאי המשך שיש בהם תוכן, אין די מידע כדי לכתוב את המיזוג מחדש
    if (!source.rows[0].ids || (source.complex && !source.joined))
      throw Error('מבנה הטבלה השתנה ולא ניתן לשמר את עיצוב התאים בבטחה. בטלו את השינוי או שמרו עותק רושם.')
    return rebuild(source, node, grid, hits)
  }
}
