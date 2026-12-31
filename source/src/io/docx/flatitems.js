// @ts-check
// פסקה ממוספרת בתא של טבלה או בהערה של Word → פריט בלי עטיפה של רשימה (doc/flatlist.js). Word סופר לפי ההגדרה גם בין
// תאים, ולכן פריט שהמספר שלו אינו ההמשך של מה שלפניו מקבל סימן שהוא ממשיך, או מספר קבוע
import { BULLET } from '../../doc/flatlist.js'
import { FlatCounter } from '../../doc/flatrows.js'
import { LEVELS, STEP, cleanLevels, firstRef, kindOf, shiftLevel } from '../../doc/listformat.js'

/** @typedef {import('../../doc/listformat.js').ListLevel} ListLevel */
/** @typedef {import('../../doc/flatlist.js').FlatItem} FlatItem */

/** @param {Map<string, import('./lists.js').NumDef>} numDefs @param {(spec: ListLevel, level: number) => boolean} plain
 * @returns {{ gap: () => void, newTable: () => void, read: (num: { numId: string, ilvl: number }, ind?: { start: number, hang: number } | null) => FlatItem }} */
export function flatReader(numDefs, plain) {
  const counter = new FlatCounter(),
    /** @type {Map<string, (number | undefined)[]>} */
    reached = new Map(), // המספרים ש־Word הגיע אליהם בכל הגדרה
    started = new Set()
  /** @param {string} numId @param {number} level */
  function wordNumber(numId, level) {
    const def = numDefs.get(numId),
      abs = def?.abs ?? numId,
      counts = reached.get(abs) || [],
      first = numId + ':' + level,
      from = started.has(first) ? undefined : def?.starts.get(level),
      n = from ?? (counts[level] ?? (def?.levels.get(level)?.start ?? 1) - 1) + 1
    started.add(first)
    const next = counts.slice(0, level)
    next[level] = n
    reached.set(abs, next)
    return n
  }
  /** @param {string} numId @param {number} level @param {{ start: number, hang: number } | null | undefined} ind @returns {FlatItem} */
  function look(numId, level, ind) {
    const { levels, multi } = numDefs.get(numId) || {},
      spec = levels?.get(level)
    if (!spec) return { level, kind: 'decimal' }
    if (!ind && plain(spec, level))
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
    read({ numId, ilvl }, ind) {
      const n = wordNumber(numId, ilvl),
        own = look(numId, ilvl, ind),
        ways = own.kind === BULLET ? [own] : [own, { ...own, flow: true }, { ...own, cont: true }],
        li = ways.find(item => counter.peek(item).n === n) || { ...own, start: n },
        { label, chain } = counter.next(li, read.length)
      // הפריט שפתח את הרצף שייך גם הוא לעמודה הממוספרת
      if (li.flow && read[chain].start == null) read[chain].flow = true
      read.push({ ...li, label })
      return read[read.length - 1]
    }
  }
}
