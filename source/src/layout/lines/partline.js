// שורה חתוכה בסוף עמוד: בשורה הבאה של הפנים יש ציון של ביאור שאין לו מקום בעמוד (למשל אחרי ביאור ארוך מעמוד באותו
// אזור), ובלי השורה הזו נשאר רווח ריק גדול. השורה נגמרת לפני הציון, ושאר הפסקה נשברת מחדש בעמוד הבא
const LEAST = 1 / 4, // החלק הקטן ביותר של שורה שנחתכה
  LEAST_COLS = 0.12, // ובטור צר, שבו הציון הראשון קרוב לתחילת השורה: כשתי מילים
  SHORT = 0.75 // שורה קצרה מזה לא נמתחת לכל הרוחב

/** הפסקה עם שורה l חתוכה, מהארוכה לקצרה. whole – הפסקה כמו שנמדדה, לפני החיתוך @param {any} it @param {number} l @param {any} measure */
export function* partLines(it, l, measure) {
  const line = it.lines[l]
  if (!it.seg?.length || it.rows || it.solid || it.heading || it.float) return
  if (it.lines.slice(l).some(x => x.start || x.end || x.cap)) return
  const from = l ? it.lines[l - 1].next : 0,
    full = measure.width - it.style.sides - (l ? 0 : it.style.indent)
  for (let k = line.next - 1; k > from; k--) {
    // ציון של ביאור אחר, צמוד למילה שאחריו, לא נשאר בסוף השורה
    if (!it.seg[k].notes || !it.seg[k - 1].sp) continue
    const part = measure.sized(it, measure.lineFrom({ ...it, seg: it.seg.slice(0, k) }, from, measure.width))
    if (part.w < full * (it.band.cols > 1 ? LEAST_COLS : LEAST)) return
    part.to = measure.posAt(it, it.seg[k - 1].to)
    part.last = false
    part.short = part.w < full * SHORT
    const lines = [...it.lines.slice(0, l), part]
    for (let i = k; i < it.seg.length; i = lines.at(-1).next)
      lines.push(measure.sized(it, measure.lineFrom(it, i, measure.width)))
    yield { ...it, lines, whole: it.whole || it }
  }
}
