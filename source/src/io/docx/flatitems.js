// @ts-check
// פסקה ממוספרת בתא של טבלה או בהערה של Word → פריט בלי עטיפה של רשימה (doc/flatlist.js). Word סופר לפי ההגדרה גם בין
// תאים, ולכן פריט שהמספר שלו אינו ההמשך של מה שלפניו מקבל סימן שהוא ממשיך, או מספר קבוע
import { BULLET, specAt } from '../../doc/flatlist.js'
import { FlatCounter } from '../../doc/flatrows.js'
import { wordCounter } from '../../doc/wordcount.js'
import { LEVELS, STEP, cleanLevels, firstRef, kindOf, labelText, shiftLevel } from '../../doc/listformat.js'

/** @typedef {import('../../doc/listformat.js').ListLevel} ListLevel */
/** @typedef {import('../../doc/flatlist.js').FlatItem} FlatItem */
/** @typedef {import('./lists.js').NumDef} NumDef */
/** @typedef {(number | undefined)[]} Counts */

/** המספרים ש־Word נותן לכל פסקה, בכל הרמות, לפי סדר הקריאה @param {Map<string, NumDef>} numDefs */
export function numberer(numDefs) {
  const count = wordCounter()
  /** @param {string} numId @param {number} level */
  return (numId, level) => {
    const def = numDefs.get(numId)
    return count(numId, level, {
      list: def?.list ?? 'n' + numId,
      level: l => def?.common.get(l),
      own: l => def?.own.get(l),
      start: l => def?.starts.get(l)
    })
  }
}
/** @param {Map<string, NumDef>} numDefs @param {(spec: ListLevel, level: number) => boolean} plain
 * @returns {{ gap: () => void, newTable: () => void, read: (num: { numId: string, ilvl: number, counts?: Counts }, ind?: { start: number, hang: number } | null) => FlatItem }} */
export function flatReader(numDefs, plain) {
  const counter = new FlatCounter(),
    number = numberer(numDefs)
  /** @param {string} numId @param {number} level @param {{ start: number, hang: number } | null | undefined} ind @returns {FlatItem} */
  function look(numId, level, ind) {
    const { levels, multi } = numDefs.get(numId) || {},
      spec = levels?.get(level)
    if (!spec) return { level, kind: 'decimal' }
    // כשרמה פנימית כותבת גם את המספר של זו שמעליה, כל הפריטים צריכים את אותה תבנית
    const joined = multi && [...levels].some(([l, other]) => firstRef(other, l) < l)
    if (!ind && !joined && plain(spec, level))
      return { level, kind: spec.fmt === 'bullet' ? BULLET : kindOf(spec, level) || 'decimal' }
    // רשימה שאינה מרובת רמות: רק התבנית של הרמה הזאת, כתובה לרמה הראשונה
    if (!multi && firstRef(spec, level) === level) {
      const { start, hang } = ind || spec.ind || { start: STEP * (level + 1), hang: STEP },
        own = { start: start - STEP * level, hang },
        usual = own.start === STEP && hang === STEP
      return {
        level,
        levels: cleanLevels([{ ...shiftLevel(spec, -level), ind: usual ? undefined : own }]) || undefined
      }
    }
    return {
      level,
      levels:
        cleanLevels(
          Array.from({ length: LEVELS }, (_, l) => {
            const own = levels.get(l) || { fmt: 'decimal', text: `%${l + 1}.` }
            return ind && l === level ? { ...own, ind } : own
          })
        ) || undefined
    }
  }
  /** @type {FlatItem[]} */
  const read = []
  return {
    gap: () => counter.gap(),
    newTable: () => counter.newTable(),
    // ind – הזחה שנקבעה בפסקה עצמה ולא ברשימה
    // counts – המספרים, כשהפסקה נספרה כבר עם הגוף
    read({ numId, ilvl, counts = number(numId, ilvl) }, ind) {
      const own = look(numId, ilvl, ind),
        start = counts[ilvl],
        ways = [own, { ...own, flow: true }, { ...own, cont: true }],
        levels = Array.from({ length: ilvl + 1 }, (_, l) => specAt(own, l)),
        wanted = labelText(levels, ilvl, counts),
        // גם הרמות שמעל הפריט, כשהן כתובות בתווית שלו
        fits = item => labelText(levels, ilvl, counter.peek(item).counts) === wanted,
        li = own.kind === BULLET ? own : [...ways, ...ways.map(w => ({ ...w, start }))].find(fits) || { ...own, start },
        { label, chain } = counter.next(li, read.length)
      // הפריט שפתח את הרצף שייך גם הוא לעמודה הממוספרת
      if (li.flow && read[chain].start == null) read[chain].flow = true
      read.push({ ...li, label })
      return read[read.length - 1]
    }
  }
}
