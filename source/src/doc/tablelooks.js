// @ts-check
// סגנונות הטבלה: מראה שלם שנשמר במאפיין אחד של הטבלה (look) – שם הסגנון ואחריו החלקים שהוא מדגיש, למשל
// "band-blue header rows". כאן רק הנתונים; הצבע והקווים של כל תא מחושבים ב־tableface.js

/** החלקים שאפשר להפעיל ולכבות, כמו ב"אפשרויות סגנון טבלה" של Word */
export const LOOK_PARTS = ['header', 'total', 'rows', 'cols', 'first', 'last']
const DEFAULT_PARTS = ['header', 'rows']

/** @typedef {{ fill?: string, ink?: string, bold?: boolean }} Face
 * @typedef {{ id: string, name: string, band?: string, header: Face, total: Face,
 *   lines: { outer?: string, sides?: string, h?: string, v?: string, under?: string, over?: string } }} Look
 *   lines: outer – המסגרת · sides – הצדדים, אם הם שונים מהמסגרת · h ו־v – קווים פנימיים לרוחב ולאורך ·
 *   under – מתחת לכותרת · over – מעל שורת הסיכום. קו שלא נכתב – אין קו */

const BOLD = { bold: true }
const LIGHT = 'single 0.5 #bfbfbf'
const DARK = 'single 1.5 #000000'

/** פס כותרת בצבע מלא, ופסים בהירים מאותו צבע */
const band = (id, name, strong, line, tint) => ({
  id: 'band-' + id,
  name,
  band: tint,
  header: { fill: strong, ink: '#ffffff', bold: true },
  total: BOLD,
  lines: { outer: `single 0.5 ${line}`, h: `single 0.5 ${line}`, over: `double 0.5 ${strong}` }
})
/** כותרת בגוון רך ופסים, בלי קווים */
const soft = (id, name, header, line, tint) => ({
  id: 'soft-' + id,
  name,
  band: tint,
  header: { fill: header, bold: true },
  total: BOLD,
  lines: { under: `single 1 ${line}`, over: `single 1 ${line}` }
})

/** @type {Look[]} */
export const LOOKS = [
  { id: 'plain', name: 'פשוט', band: '#f2f2f2', header: BOLD, total: BOLD, lines: { over: 'single 0.5 #7f7f7f' } },
  {
    id: 'grid',
    name: 'רשת',
    band: '#f2f2f2',
    header: BOLD,
    total: BOLD,
    lines: { outer: 'single 0.5 #000000', h: 'single 0.5 #000000', v: 'single 0.5 #000000' }
  },
  {
    id: 'light',
    name: 'קווים דקים',
    band: '#f7f7f7',
    header: BOLD,
    total: BOLD,
    lines: { outer: LIGHT, sides: 'none', h: LIGHT, under: 'single 1 #595959', over: 'single 1 #595959' }
  },
  {
    id: 'book',
    name: 'ספר קלאסי',
    band: '#f4f1ea',
    header: BOLD,
    total: BOLD,
    lines: { outer: DARK, sides: 'none', under: 'single 0.75 #000000', over: 'single 0.75 #000000' }
  },
  {
    id: 'framed',
    name: 'מסגרת',
    band: '#f2f2f2',
    header: BOLD,
    total: BOLD,
    lines: { outer: DARK, h: LIGHT, v: LIGHT, under: 'single 0.75 #000000', over: 'single 0.75 #000000' }
  },
  {
    id: 'double',
    name: 'מסגרת כפולה',
    band: '#f4f1ea',
    header: BOLD,
    total: BOLD,
    lines: { outer: 'double 0.75 #000000', under: 'single 0.5 #000000', over: 'single 0.5 #000000' }
  },
  band('blue', 'כותרת כחולה', '#1f4e79', '#9dc3e6', '#deebf7'),
  band('green', 'כותרת ירוקה', '#385723', '#a9d18e', '#e2f0d9'),
  band('wine', 'כותרת בורדו', '#7b2036', '#dba7b3', '#f6e6ea'),
  band('brown', 'כותרת חומה', '#6b4a21', '#cfb48c', '#f5ecdf'),
  band('black', 'כותרת שחורה', '#262626', '#a6a6a6', '#ededed'),
  soft('blue', 'פסים כחולים', '#bdd7ee', '#2e75b6', '#eaf3fa'),
  soft('gold', 'פסים בגוון זהב', '#f0dfb4', '#a67c1b', '#fbf5e6'),
  soft('gray', 'פסים אפורים', '#d9d9d9', '#595959', '#f2f2f2')
]
const byId = new Map(LOOKS.map(look => [look.id, look]))

/** @param {string | null | undefined} value המאפיין look
 * @returns {{ look: Look, parts: Set<string> } | null} null – אין סגנון, או סגנון שהגרסה הזו לא מכירה */
export function readLook(value) {
  const [id, ...parts] = (value || '').split(' ')
  const look = byId.get(id)
  return look ? { look, parts: new Set(parts.filter(p => LOOK_PARTS.includes(p))) } : null
}
/** @param {string} id @param {Iterable<string>} [parts] */
export const lookText = (id, parts = DEFAULT_PARTS) => {
  const on = new Set(parts)
  return [id, ...LOOK_PARTS.filter(p => on.has(p))].join(' ')
}
