// @ts-check
// הקווים, השוליים וכיוון הטקסט של תא בטבלה.
//   קו הוא מחרוזת: "single 0.5 #888888" (סוג, עובי בנקודות, צבע), או "none" – בלי קו
//   edges בתא: קו לכל צד שנקבע לו קו משלו. start ו־end הם לפי כיוון הטבלה: בטבלה עברית start הוא ימין.
//   down ו־up הם אלכסונים: מלמעלה בשמאל למטה, ומלמטה בשמאל למעלה
//   pad: שוליים במ״מ – [למעלה, התחלה, למטה, סוף]

export const SIDES = ['top', 'start', 'bottom', 'end']
export const EDGES = [...SIDES, 'down', 'up']
export const LINE_STYLES = { single: 'solid', dashed: 'dashed', dotted: 'dotted', double: 'double' }
export const LINE_WIDTHS = [0.25, 0.5, 0.75, 1, 1.5, 2.25, 3, 4.5, 6]
/** הקו של טבלה רגילה */
export const GRID_LINE = 'single 0.5 #888888'
export const TURNS = ['down', 'up'] // כיוון הטקסט בתא: מלמעלה למטה, מלמטה למעלה

/** @param {string} style @param {number} width @param {string} color */
export const lineOf = (style, width, color) => `${style} ${width} ${color.toLowerCase()}`

/** @param {any} value @returns {{ style: string, width: number, color: string } | null} */
export function readLine(value) {
  const [style, width, color] = String(value || '').split(' ')
  return style in LINE_STYLES && +width >= 0.25 && +width <= 6 && /^#[0-9a-f]{6}$/i.test(color || '')
    ? { style, width: +width, color }
    : null
}

/** הקו ב־CSS, או null כשאין קו */
export function lineCss(value) {
  if (value === GRID_LINE) return '1px solid #999' // כמו בטבלה בלי עיצוב (styles/03-editor.css)
  const line = readLine(value)
  if (!line) return null
  // ב־Word העובי של קו כפול הוא של כל אחד מהקווים. פחות מ־3 פיקסלים הדפדפן מצייר קו אחד
  const width = line.style === 'double' ? `max(3px, ${line.width * 3}pt)` : line.width + 'pt'
  return `${width} ${LINE_STYLES[line.style]} ${line.color}`
}

const cleanLine = value => (value === 'none' ? 'none' : readLine(value) ? String(value) : undefined)

/** רק צדדים וקווים תקינים, תמיד באותו סדר; null – אין לתא קווים משלו @param {any} edges */
export function cleanEdges(edges) {
  const list = EDGES.map(side => [side, cleanLine(edges?.[side])]).filter(([, line]) => line)
  return list.length ? Object.fromEntries(list) : null
}
export const edgesText = edges => (edges ? EDGES.flatMap(s => (edges[s] ? `${s}:${edges[s]}` : [])).join(';') : null)
export const parseEdges = text =>
  text ? cleanEdges(Object.fromEntries(text.split(';').map(part => part.split(':')))) : null

const MOST_PAD = 50
/** @param {any} pad @returns {number[] | null} */
export function cleanPad(pad) {
  if (!Array.isArray(pad) || pad.length !== 4) return null
  const mm = pad.map(v => Math.round(Number(v) * 10) / 10)
  return mm.every(v => v >= 0 && v <= MOST_PAD) ? mm : null
}
export const parsePad = text => (text ? cleanPad(text.split(' ')) : null)

export const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)
