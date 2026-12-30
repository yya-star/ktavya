// עמודים מלאים וזוג ביאורים צמוד (footlayout.js): פיזור הרווח שנשאר בין הגוף לביאורים, מקום למדור שמתחת לזוג,
// ושני טורי הזוג שנגמרים באותו קו. כל חלק נבחר לחוד בהגדרות › למפתחים (layout/adaptive.js)
import { countLines, px } from './stream.js'
import { PAIR_BELOW, PAIR_GAP } from '../../doc/notelook.js'
import { MM } from '../../util.js'

/** fill – מילוי העמוד; pair – הזוג; below – מרווח מתחת לביאור הקצר; short – 'body': בעמוד קצר הביאורים צמודים לגוף */
export const fillOpts = { fill: true, pair: true, below: true, sides: true, short: 'page' }

// כמה מותר לרווח בין השורות לגדול בלי שזה ייראה לעין: חלק מגובה השורה, ולכל היותר בפיקסלים
const LINE_PART = 0.08,
  LINE_MAX = 1.8,
  // מדור שמתחת לזוג לא תופס יותר מזה, כדי שלזוג יישאר רוב המקום
  BOTTOM_PART = 0.45
// מה שהגובה שלו לא נקבע לפי מספר השורות
const FIXED = '.dropcap,.goblet,table,img,figure,.titlepage'

const box = e => e.getBoundingClientRect()
const lineOf = e => {
  const cs = getComputedStyle(e)
  return parseFloat(cs.lineHeight) || (parseFloat(cs.fontSize) || 16) * 1.2
}
const slack = h => Math.min(LINE_MAX, h * LINE_PART)

/** הרווח שנשאר בעמוד מתחלק לפני הפסקאות ובין השורות של הגוף, לפי היחס שבין המקום שיש בשניהם
 * @param {any} page FootLayout, אחרי שנקבע מה נכנס לעמוד ולפני שהביאורים יורדים לתחתית */
export function stretchBody(page) {
  const free = page.freeSpace(),
    pieces = page.pieces.map(p => p.el)
  if (free < 1 || !pieces.length || pieces.some(e => e.querySelector('.titlepage'))) return
  const cols = page.cols > 1 || page.mixed,
    line = page.lineH()
  const gaps = []
  // בטורים מאוזנים רווח לפני פסקה היה משנה את האיזון ביניהם
  if (!cols) pieces.slice(1).forEach((e, i) => gaps.push({ e, most: page.pieces[i + 1].it.heading ? line : line / 2 }))
  const texts = page.pieces
    .filter(p => !p.it.heading && !p.el.querySelector(FIXED) && p.el.firstElementChild)
    .map(p => {
      const e = /** @type {HTMLElement} */ (p.el.firstElementChild),
        h = lineOf(e)
      return { e, h, n: countLines(p.el), most: slack(h), old: e.style.lineHeight }
    })
  const total = gaps.reduce((a, g) => a + g.most, 0) + texts.reduce((a, t) => a + t.n * t.most, 0)
  if (!total) return
  const apply = part => {
    for (const g of gaps) g.e.style.marginTop = part ? px(g.most * part) : ''
    for (const t of texts) t.e.style.lineHeight = part ? px(t.h + t.most * part) : t.old
  }
  let part = Math.min(1, free / total)
  // בטורים הרווח נראה רק בטור אחד, ולכן אותה תוספת לשורה ממלאת יותר
  if (cols) part = Math.min(1, (free * page.maxCols()) / total)
  for (let n = 0; n < 4; n++) {
    apply(part)
    const over = -page.freeSpace()
    if (over <= 0.3) return
    part = Math.max(0, part * (1 - Math.max(over / free, 0.05)))
  }
  apply(0)
}

/** המקום שמדור תחתון צריך, כשהמדור שמעליו לבדו היה ממלא את כל העמוד ולא משאיר לו שורה
 * @param {any} page @param {any} stream @param {HTMLElement} host @param {number} room */
export function roomBelow(page, stream, host, room, cols = 1) {
  const { row, hosts } = page.flow.band(host, Array(cols).fill(1), 'flow-bottom' + (cols > 1 ? ' flow-ncols' : ''))
  stream.fork().consume(hosts[0], room * BOTTOM_PART * cols, [])
  const h = box(row).height
  row.remove()
  // בכמה טורים – שורה נוספת, כי הביאורים לא תמיד מתחלקים בשווה
  return cols > 1 ? h / cols + 20 : h
}

export const pairGap = L => (fillOpts.pair ? (L.body?.pairGap ?? PAIR_GAP) * MM : null)
export const pairBelow = L => (fillOpts.pair && fillOpts.below ? (L.body?.pairBelow ?? PAIR_BELOW) * MM : 0)

/** הטור הקצר של הזוג מתרווח מעט, והארוך מצטופף מעט אם צריך, כדי שהמרווח בין הקצר לשורות הרחבות יהיה below
 * @param {HTMLElement} notes @param {number} [below] */
export function alignPair(notes, below = 0) {
  const pair = notes.querySelector(':scope > .flow-pair')
  if (!pair?.nextElementSibling?.classList.contains('flow-wide')) return
  const sides = [...pair.children].map(lane => {
    const list = /** @type {HTMLElement[]} */ ([...lane.querySelectorAll('.flow-note')])
    return { lane, list, hs: list.map(lineOf) }
  })
  if (sides.some(s => !s.list.length)) return
  const bottom = s => Math.max(...s.list.map(e => box(e).bottom))
  const set = (s, add) => s.list.forEach((e, i) => (e.style.lineHeight = px(s.hs[i] + add)))
  const move = (s, want) => {
    const from = bottom(s),
      most = slack(Math.min(...s.hs)),
      lines = Math.max(1, Math.round((from - box(s.lane).top) / s.hs[0]))
    const each = Math.max(-most, Math.min(most, want / lines))
    if (Math.abs(want) > 0.5) set(s, each)
  }
  const [short, long] = sides.sort((a, b) => bottom(a) - bottom(b))
  move(short, bottom(long) - bottom(short) - below)
  const left = bottom(short) + below - bottom(long)
  if (left < -0.5) move(long, left)
}
