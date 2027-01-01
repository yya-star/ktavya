// שורה חתוכה בסוף עמוד: בשורה הבאה של הפנים יש ציון של ביאור שאין לו מקום בעמוד (למשל אחרי ביאור ארוך מעמוד באותו
// אזור), ובלי השורה הזו נשאר רווח ריק גדול. השורה נגמרת לפני הציון, ושאר הפסקה נשברת מחדש בעמוד הבא
const LEAST = 1 / 4, // החלק הקטן ביותר של שורה שנחתכה
  LEAST_COLS = 0.12, // ובטור צר, שבו הציון הראשון קרוב לתחילת השורה: כשתי מילים
  SHORT = 0.75, // שורה קצרה מזה לא נמתחת לכל הרוחב
  // שורה שנחתכת קצרה: רווחים רחבים יותר בין המילים בשורות שלפניה באותו עמוד מורידים אליה מילים, עד שהיא מתמלאת
  WIDER = [1.04, 1.08, 1.12, 1.16, 1.2, 1.25, 1.32, 1.4, 1.5, 1.6]

// השורות מ־first ועד הקטע k, כשהאחרונה בהן מלאה; null – אין רווחים שנותנים זאת באותו מספר שורות
function filled(it, first, l, k, measure, full) {
  if (first >= l || it.style.align !== 'justify' || it.lines.slice(first, l).some(x => x.start || x.end || x.cap))
    return null
  const upTo = { ...it, seg: it.seg.slice(0, k) }
  for (const scale of WIDER)
    // הרווח הרחב מתחיל בשורה from: אם בכל השורות יורדות יותר מדי מילים, מספיק חלק מהן
    for (let from = first; from < l; from++) {
      const lines = it.lines.slice(first, from)
      for (let i = from ? it.lines[from - 1].next : 0; i < k && lines.length <= l - first; i = lines.at(-1).next)
        lines.push(measure.lineFrom(upTo, i, measure.width, 0, 0, scale))
      if (lines.length !== l - first + 1 || lines.at(-1).next !== k) continue
      if (lines.at(-1).w >= full * SHORT) return lines.map((x, j) => (j < from - first ? x : measure.sized(it, x)))
    }
  return null
}

/** הפסקה עם שורה l חתוכה, מהארוכה לקצרה. whole – הפסקה כמו שנמדדה, לפני החיתוך; first – השורה הראשונה שלה בעמוד
 * @param {any} it @param {number} l @param {any} measure @param {number} [first] */
export function* partLines(it, l, measure, first = l) {
  const line = it.lines[l]
  if (!it.seg?.length || it.rows || it.solid || it.heading || it.float) return
  if (it.lines.slice(l).some(x => x.start || x.end || x.cap)) return
  const from = l ? it.lines[l - 1].next : 0,
    full = measure.width - it.style.sides - (l ? 0 : it.style.indent)
  for (let k = line.next - 1; k > from; k--) {
    // ציון של ביאור אחר, צמוד למילה שאחריו, לא נשאר בסוף השורה
    if (!it.seg[k].notes || !it.seg[k - 1].sp) continue
    let part = measure.sized(it, measure.lineFrom({ ...it, seg: it.seg.slice(0, k) }, from, measure.width))
    if (part.w < full * (it.band.cols > 1 ? LEAST_COLS : LEAST)) return
    const before = part.w < full * SHORT ? filled(it, first, l, k, measure, full) : null
    if (before) {
      part = before.pop()
      part.squeeze = 0
    }
    part.to = measure.posAt(it, it.seg[k - 1].to)
    part.last = false
    part.short = part.w < full * SHORT
    const lines = [...(before ? [...it.lines.slice(0, first), ...before] : it.lines.slice(0, l)), part]
    for (let i = k; i < it.seg.length; i = lines.at(-1).next)
      lines.push(measure.sized(it, measure.lineFrom(it, i, measure.width)))
    yield { ...it, lines, whole: it.whole || it }
  }
}
