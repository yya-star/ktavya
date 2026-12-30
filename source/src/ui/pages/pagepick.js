// @ts-check
// אילו עמודים מודפסים ואיך הם יושבים על הדף – חשבון בלבד, בלי ממשק: טווחים ("1,3,5-8"), זוגיים ואי־זוגיים, סדר הפוך,
// עותקים, וכמה עמודים על כל צד של דף. הסידור עצמו – printarrange.js.

/** מידות נייר במ״מ, לאורך */
export const PAPERS = {
  a3: [297, 420],
  a4: [210, 297],
  a5: [148, 210],
  letter: [215.9, 279.4],
  legal: [215.9, 355.6]
}
export const PER_SHEET = [1, 2, 4, 6, 9, 16]

/** "1,3,5-8" (גם "5-" עד הסוף, "-3" מההתחלה, ומקף או קו מפריד) → מספרי עמודים; ‎null כשהרשימה אינה תקינה או מחוץ לחיבור
 * @param {string} text @param {number} total @returns {number[] | null} */
export function parseRanges(text, total) {
  const out = []
  const joined = String(text).replace(/\s*([-–—־])\s*/g, '$1') // "5 - 8" הוא טווח אחד
  for (const part of joined.split(/[,;،\s]+/)) {
    if (!part) continue
    const m = /^(\d*)([-–—־]?)(\d*)$/.exec(part)
    if (!m || (!m[1] && !m[3])) return null
    const from = m[1] ? +m[1] : 1,
      to = m[2] ? (m[3] ? +m[3] : total) : from
    if (from < 1 || to < 1 || from > total || to > total) return null
    // "8-5" – מהסוף להתחלה, כמו ב־Word
    const step = from <= to ? 1 : -1
    for (let n = from; n !== to + step; n += step) out.push(n)
  }
  return out.length ? out : null
}

/** @typedef {{ which: 'all' | 'current' | 'ranges', ranges?: string, current?: number, parity?: 'all' | 'odd' | 'even',
 *   reverse?: boolean }} Pick */
/** מספרי העמודים להדפסה, לפי הסדר @param {Pick} pick @param {number} total @returns {number[] | null} */
export function pickPages(pick, total) {
  let list =
    pick.which === 'current'
      ? [Math.max(1, Math.min(total, pick.current || 1))]
      : pick.which === 'ranges'
        ? parseRanges(pick.ranges || '', total)
        : Array.from({ length: total }, (_, i) => i + 1)
  if (!list) return null
  if (pick.parity === 'odd') list = list.filter(n => n % 2)
  if (pick.parity === 'even') list = list.filter(n => n % 2 === 0)
  return pick.reverse ? list.reverse() : list
}

const GRIDS = {
  1: [[1, 1]],
  2: [
    [2, 1],
    [1, 2]
  ],
  4: [[2, 2]],
  6: [
    [3, 2],
    [2, 3]
  ],
  9: [[3, 3]],
  16: [[4, 4]]
}
/** איך העמודים יושבים על הדף: מידות הדף, טורים ושורות, גודל המשבצת וההקטנה. נבחר הסידור שבו העמודים הכי גדולים
 * @param {{ W: number, H: number, per?: number, paper?: string }} o מידות העמוד במ״מ; paper ריק – כגודל העמוד */
export function sheetGrid({ W, H, per = 1, paper = '' }) {
  const own = PAPERS[paper] || [W, H]
  const papers = [own, [own[1], own[0]]]
  let best = null
  for (const [PW, PH] of papers)
    for (const [cols, rows] of GRIDS[per] || GRIDS[1]) {
      // מרווח קטן בין העמודים; עמוד אחד על דף משלו ממלא אותו
      const gap = per > 1 ? 4 : 0
      const cw = (PW - gap * (cols + 1)) / cols,
        ch = (PH - gap * (rows + 1)) / rows
      const scale = Math.min(cw / W, ch / H)
      if (!best || scale > best.scale + 1e-6) best = { PW, PH, cols, rows, cw, ch, gap, scale }
    }
  return /** @type {NonNullable<typeof best>} */ (best)
}

/** חלוקת העמודים לדפים, עם העותקים. ממוין – חיבור שלם ואחריו חיבור שלם
 * @param {number[]} pages @param {{ per?: number, copies?: number, collate?: boolean }} o @returns {number[][]} */
export function sheetsOf(pages, { per = 1, copies = 1, collate = true }) {
  const one = []
  for (let i = 0; i < pages.length; i += per) one.push(pages.slice(i, i + per))
  return collate
    ? Array.from({ length: copies }, () => one).flat()
    : one.flatMap(sheet => Array.from({ length: copies }, () => sheet))
}
