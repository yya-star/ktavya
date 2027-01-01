// @ts-check
// מידות הטבלה כפי שהן מוצגות: התאמת הרוחב (fit), רוחב העמודות וגובה השורות. משמש את העורך, את מנועי העימוד ואת ייצוא HTML.
//   fit: null – רוחב קבוע לפי העמודות (בלי רוחב לעמודות – כל הרוחב, בחלוקה שווה) · 'window' – תמיד כל רוחב הטקסט,
//   לפי היחס שבין העמודות · 'contents' – לפי מה שכתוב בתאים
//   בשורה: height במ״מ · rule 'exact' – בדיוק הגובה הזה, ואחרת לפחות · split – מותר לשורה להימשך לעמוד הבא
import { DOMSerializer } from 'prosemirror-model'
import { TableGrid } from './tablegrid.js'
import { allWidths } from './tablewidths.js'
import { faceCss } from './tableface.js'
import { cleanIndent } from './tableattrs.js'

export const FITS = ['contents', 'window']
const add = widths => widths.reduce((a, b) => a + b, 0)
const near = n => Math.round(n * 100) / 100

/** @param {any} table @param {TableGrid} grid @param {boolean} flexible
 * @returns {{ table: string, cell?: (cell: { col: number, colspan: number }) => string }} */
function sizeCss(table, grid, flexible) {
  if (table.attrs.fit === 'contents') return { table: 'table-layout: auto; width: auto; max-width: 100%' }
  const { widths } = grid
  if (!widths.some(w => w)) return { table: '' }
  const fixed = allWidths(widths),
    total = add(widths.map(w => w || 0)),
    percent = fixed && (flexible || table.attrs.fit === 'window')
  const css = !fixed
    ? ''
    : table.attrs.fit === 'window'
      ? 'table-layout: fixed; width: 100%'
      : `table-layout: fixed; width: ${near(total)}px` + (flexible ? '; max-width: 100%' : '')
  return {
    table: css,
    cell({ col, colspan }) {
      const own = widths.slice(col, col + colspan)
      if (!allWidths(own)) return ''
      return `width: ${percent ? near((add(own) * 100) / total) + '%' : near(add(own)) + 'px'}`
    }
  }
}

const merged = row => row.content.content.some(cell => cell.attrs.colspan > 1)

/** העמודות והרוחב שלהן, או null כשאין צורך. הדפדפן קובע את העמודות לפי השורה הראשונה, ותא ממוזג שם היה מחלק את
 * הרוחב שלו שווה בשווה בין העמודות שמתחתיו @param {any} table @param {any} [first] השורה הראשונה שמוצגת
 * @param {boolean} [flexible] */
export function columnGroup(table, first = table.firstChild, flexible = false) {
  if (!first || !merged(first)) return null
  const grid = new TableGrid(table),
    { cell } = sizeCss(table, grid, flexible)
  if (!cell) return null
  const group = document.createElement('colgroup')
  for (let col = 0; col < grid.width; col++) {
    const column = document.createElement('col')
    column.style.cssText = cell({ col, colspan: 1 })
    group.append(column)
  }
  return group
}

/** @type {WeakMap<any, any>[]} */
const styled = [new WeakMap(), new WeakMap()]
/** הסגנון של הטבלה ושל כל תא: המידות, הקווים והרקע. rows – לפי הסדר של השורות ושל התאים בהן, או null כשאין מה
 * להוסיף לתאים. flexible – במקום צר מהטבלה (טור, דף אחר) הטבלה מצטמצמת ולא חורגת
 * @param {any} table @param {boolean} [flexible] @returns {{ table: string, rows: string[][] | null }} */
export function tableStyles(table, flexible = false) {
  const cache = styled[flexible ? 1 : 0]
  let made = cache.get(table)
  if (made) return made
  const grid = new TableGrid(table),
    size = sizeCss(table, grid, flexible),
    face = faceCss(table, grid),
    { dir, align } = table.attrs,
    indent = align ? null : cleanIndent(table.attrs.indent)
  const css = [size.table]
  if (face) css.push('border: 0 none')
  if (dir === 'ltr') css.push('direction: ltr')
  if (indent) {
    css.push(`margin-right: ${indent}mm`)
    if (!size.table || table.attrs.fit === 'window') css.push(`width: calc(100% - ${indent}mm)`)
  }
  /** @type {string[][] | null} */
  let rows = null
  if (size.cell || face) {
    rows = grid.rows.map(() => [])
    for (const cell of grid.cells)
      rows[cell.row].push([size.cell?.(cell), face?.(cell)].filter(part => part).join('; '))
  }
  made = { table: css.filter(part => part).join('; '), rows }
  cache.set(table, made)
  return made
}

const slices = new WeakMap()
/** חלק של טבלה שנחתכה בין עמודים. התאים בו נראים כמו בטבלה השלמה @param {any} table @param {any} rows @param {any} [marks] */
export function tableSlice(table, rows, marks) {
  const part = table.type.create(table.attrs, rows, marks)
  slices.set(part, table)
  return part
}

/** הטבלה ב־DOM עם כל המידות והעיצוב, למי שלא מציג אותה דרך העורך
 * @param {any} node @param {DOMSerializer} ser */
export function tableDOM(node, ser) {
  const { dom, contentDOM } = DOMSerializer.renderSpec(document, node.type.spec.toDOM(node))
  contentDOM?.append(ser.serializeFragment(node.content))
  const whole = slices.get(node) || node,
    styles = tableStyles(whole, true)
  const at = /** @type {HTMLTableElement} */ (dom)
  at.style.cssText += styles.table
  const group = columnGroup(whole, node.firstChild, true)
  if (group) at.prepend(group)
  if (styles.rows) {
    const places = new Map(whole.content.content.map((row, i) => [row, i]))
    node.forEach((row, _, r) =>
      styles.rows[whole === node ? r : places.get(row)]?.forEach(
        (css, i) => css && (at.rows[r].cells[i].style.cssText += css)
      )
    )
  }
  return { dom: at }
}

const CHAR = 8 // רוחב ממוצע של אות, בפיקסלים
const MOST = 60 // אותיות: תא ארוך מזה נשבר לשורות
/** הערכת רוחב העמודות של טבלה לפי התוכן, כשאין אפשרות למדוד אותה על המסך */
export function contentWidths(table) {
  const grid = new TableGrid(table),
    chars = Array(grid.width).fill(2)
  for (const { node, col, colspan } of grid.cells) {
    let most = 0
    node.forEach(p => (most = Math.max(most, p.textContent.length)))
    const each = Math.min(MOST, most) / colspan
    for (let i = col; i < col + colspan; i++) chars[i] = Math.max(chars[i], each)
  }
  return chars.map(n => Math.round(n * CHAR + 14))
}

const frozen = new WeakMap()
/** אותה טבלה ברוחב עמודות קבוע: חלקים של טבלה לפי תוכן שנחתכה בין עמודים חייבים להישאר באותו רוחב */
export function frozenTable(table) {
  if (table.attrs.fit !== 'contents') return table
  let made = frozen.get(table)
  if (!made) {
    const grid = new TableGrid(table)
    grid.widths = contentWidths(table)
    made = table.type.create({ ...table.attrs, fit: null }, grid.build().table.content)
    frozen.set(table, made)
  }
  return made
}

const HEIGHT = { min: 2, max: 250 }
/** גובה שורה תקין במ״מ (בעשיריות), או null */
export const cleanHeight = value => {
  const mm = Math.round(+value * 10) / 10
  return mm >= HEIGHT.min && mm <= HEIGHT.max ? mm : null
}

/** @param {any} attrs מאפייני השורה */
export function rowDOM({ height, rule, split }) {
  const mm = cleanHeight(height)
  return {
    style: mm ? `height: ${mm}mm` : null,
    'data-rule': mm && rule === 'exact' ? 'exact' : null,
    'data-split': split ? '1' : null
  }
}
/** @param {HTMLElement} dom */
export function parseRow(dom) {
  const { height } = dom.style
  const mm = height.endsWith('mm') ? cleanHeight(parseFloat(height)) : null
  return {
    height: mm,
    rule: mm && dom.dataset.rule === 'exact' ? 'exact' : null,
    split: dom.dataset.split === '1'
  }
}
