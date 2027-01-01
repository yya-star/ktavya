// @ts-check
// ביאור שלא היה לו מקום בעמוד של הציון שלו, ומתחיל רק באחד העמודים שאחריו. החלוקה כבר נקבעה, וכאן רק מודיעים עליה

/** הודעה אחת לכל עמוד שיש בו ציונים כאלה. to – העמוד שבו מתחיל הביאור (הראשון, כשיש כמה)
 * @param {any[]} items @param {any[]} lanes @param {import('./places.js').Places} places @param {number} offset כמה עמודים
 *   לפני הקטע הזה של החיבור @returns {{ kind: string, page: number, to: number, msg: string }[]} */
export function lateNotes(items, lanes, places, offset) {
  /** @type {Map<number, number[]>} */
  const late = new Map()
  for (const item of items)
    for (const [i, note] of (item.notes || []).entries()) {
      // כותרת בשוליים עומדת ליד השורה שלה, וציון שבתוך ביאור נמצא בעמוד של אותו ביאור
      if (note.inner || lanes[note.lane].side) continue
      const from = places.page(item.key, item.marks?.[i] ?? note.off),
        to = places.page(note.id)
      if (from == null || to == null || to <= from) continue
      const list = late.get(from)
      if (list) list.push(to)
      else late.set(from, [to])
    }
  return [...late].map(([page, starts]) => {
    const to = Math.min(...starts)
    return {
      kind: 'late',
      page: page + offset,
      to: to + offset,
      msg: message(starts.length, to, Math.max(...starts), offset)
    }
  })
}

function message(count, first, last, offset) {
  const from = first + offset + 1
  if (count === 1) return `הערה שהציון שלה כאן מתחילה רק בעמוד ${from}`
  return first === last
    ? `${count} הערות שהציון שלהן כאן מתחילות רק בעמוד ${from}`
    : `${count} הערות שהציון שלהן כאן מתחילות רק בעמודים ${from}–${last + offset + 1}`
}
