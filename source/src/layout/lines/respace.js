// טורי גוף שלא נגמרים יחד, בדרך כלל כי מספר השורות אי־זוגי: פסקה אחת נשברת מחדש ברווחים מעט צרים או רחבים יותר בין
// המילים, כדי שתפסיד או תרוויח שורה. כמו היישור של הגיליונות בפריסת ההדפסה (ui/pages/sheetalign.js) ושל הביאורים (notes.js)
import { SCALES, FAR } from './notes.js'

// ובטור קצר של פסקה אחת גם זה לא תמיד מספיק. רווח של שני שלישים מהרגיל הוא הצר ביותר שמקובל בסדר
const LAST = [0.76, 0.72, 0.68, 1.75, 1.9]
const PARAS = 4, // כמה פסקאות מנסים: מי שהשורה האחרונה שלהן הכי קצרה, ומי שהכי מלאה
  LEAST = 2 // שורות: בפסקה קצרה מזה אין מה לשנות

const plain = ({ block: b, from, to }) =>
  !!b.seg?.length &&
  !b.rows &&
  !b.solid &&
  !b.heading &&
  !b.float &&
  b.style.align === 'justify' &&
  // פסקה שממשיכה בעמוד הבא הייתה משנה גם אותו
  to === b.lines.length &&
  to - from >= LEAST &&
  !b.lines.some(x => x.start || x.end || x.cap)

// השורות מ־from והלאה ברווחים אחרים; null – מספר השורות לא השתנה
function broken(it, from, scale, measure) {
  const lines = it.lines.slice(0, from)
  for (let i = from ? it.lines[from - 1].next : 0; i < it.seg.length; i = lines.at(-1).next)
    lines.push(measure.lineFrom(it, i, measure.width, 0, 0, scale))
  if (lines.length === it.lines.length) return null
  return { ...it, lines: lines.map((x, i) => (i < from ? x : measure.sized(it, x))), whole: it.whole || it }
}

/** הפסקאות של הרצף בשבירות אחרות, מהשינוי הקטן לגדול
 * @param {{ block: any, from: number, to: number }[]} pieces @param {any} measure @returns {Generator<{ was: any, now: any }>} */
export function* respaced(pieces, measure) {
  const list = pieces.filter(plain).map(p => ({ ...p, fill: p.block.lines.at(-1).w })),
    short = list.toSorted((a, b) => a.fill - b.fill).slice(0, PARAS),
    full = list.toSorted((a, b) => b.fill - a.fill).slice(0, PARAS)
  for (const scale of [...SCALES, ...FAR, ...LAST])
    for (const { block, from } of scale < 1 ? short : full) {
      const now = broken(block, from, scale, measure)
      if (now) yield { was: block, now }
    }
}
