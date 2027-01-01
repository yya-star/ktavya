// @ts-check
// הספירה של Word. המונים שייכים להגדרת הרשימה (abstractNum), וכל המופעים שלה (num) ממשיכים אותם; מופע שיש לו מספר התחלה
// לרמה מתחיל ממנו בפעם הראשונה שהוא מופיע ברמה הזאת, ורק בה.

/** @typedef {{ start?: number | null, restart?: string | null }} Level */
/** @typedef {{ list: string, level: (l: number) => Level | undefined, own?: (l: number) => Level | undefined,
 *   start: (l: number) => number | undefined }} Instance
 * list – ההגדרה המשותפת; level – הרמות שלה; own – רמות שהמופע מגדיר בעצמו; start – מספר ההתחלה שהמופע קובע לרמה */

const DEPTH = 9

/** @returns {(id: string, level: number, instance: Instance) => (number | undefined)[]} המספרים בכל הרמות, אחרי הפסקה הזאת */
export function wordCounter() {
  /** @type {Map<string, { counts: (number | undefined)[], from: (number | undefined)[] }>} */
  const lists = new Map(), // from – המספר שרמה שאופסה תתחיל ממנו
    used = new Set()
  return (id, level, { list, level: common, own, start }) => {
    const state = lists.get(list) || { counts: [], from: [] },
      { counts, from } = state
    lists.set(list, state)
    /** @param {number} l */
    const firstTime = l => {
      const key = id + ':' + l
      if (used.has(key)) return undefined
      used.add(key)
      return start(l)
    }
    /** @param {number} l */
    const first = l => from[l] ?? common(l)?.start ?? own?.(l)?.start ?? 1

    const fresh = firstTime(level)
    if (fresh != null) {
      counts[level] = undefined
      from[level] = fresh
    }
    // רמה גבוהה שעוד לא נספרה מקבלת כאן את המספר הראשון שלה, והפריט הבא בה הוא השני
    for (let l = 0; l < level; l++) if (counts[l] == null) counts[l] = firstTime(l) ?? first(l)
    const now = counts[level]
    counts[level] = now == null ? first(level) : now + 1
    for (let l = level + 1; l < DEPTH; l++) {
      const spec = own?.(l) ?? common(l),
        after = spec?.restart
      // lvlRestart: ‏0 – לא מתאפסת; אחרת – מתאפסת רק אחרי הרמה הזאת או גבוהה ממנה
      if (after != null && after !== '' && level >= +after) continue
      counts[l] = undefined
      from[l] = start(l) ?? spec?.start ?? undefined
    }
    return [...counts]
  }
}
