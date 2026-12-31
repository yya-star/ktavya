// @ts-check
// איפה Word ישבור שורות: לפי מילים שלמות. חלוקת הרוחב הכולל ברוחב השורה נותנת פחות שורות ממה שיוצא בטור צר

/** @typedef {{ text: string, size: number, font: string, bold?: boolean }} Part */
/** @param {(Part | null)[]} parts קטעי הטקסט לפי הסדר; null – שורה חדשה
 * @param {number} room רוחב השורה בנקודות @param {(text: string, font: string, size: number, bold?: boolean) => number} measure
 * @returns {{ lines: number, wide: number }} wide – השורה הרחבה */
export function wrapLines(parts, room, measure) {
  let lines = 1,
    x = 0,
    wide = 0,
    word = 0,
    gap = 0
  const flush = () => {
    if (!word) return
    const over = x && x + gap + word > room
    if (over) lines++
    x = x && !over ? x + gap + word : word
    wide = Math.max(wide, x)
    word = gap = 0
  }
  for (const part of parts) {
    if (!part) {
      flush()
      lines++
      x = gap = 0
      continue
    }
    for (const bit of part.text.match(/\S+|\s+/g) || []) {
      const w = measure(bit, part.font, part.size, part.bold)
      if (/\S/.test(bit)) word += w
      else {
        flush()
        gap += w
      }
    }
  }
  flush()
  return { lines, wide }
}
