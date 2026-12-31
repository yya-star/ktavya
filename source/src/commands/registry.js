// @ts-check
// רישום הפקודות: מפת הפקודות (מסננת מודולים כבויים), def ועזרים משותפים
import { docState } from '../ctx/doc.js'
import { commandHidden } from '../app/modules.js'

// רישום הפקודות: שם עברי, קבוצה, קיצור ברירת מחדל ופעולה

// פקודה של מודול כבוי לא נראית לאף אחד (סרגל, F2, קיצורים, תפריטים, הגדרות) – get/values/has מסננים אותה
class CommandMap extends Map {
  get(id) {
    const c = super.get(id)
    return c && commandHidden(c) ? undefined : c
  }
  has(id) {
    return !!this.get(id)
  }
  *values() {
    for (const c of super.values()) if (!commandHidden(c)) yield c
  }
  /** @returns {any} */
  *entries() {
    for (const c of this.values()) yield [c.id, c]
  }
  /** @returns {any} */
  [Symbol.iterator]() {
    return this.entries()
  }
  raw(id) {
    return super.get(id)
  }
}
export const commands = new CommandMap()

export function def(id, name, group, run, opts = {}) {
  commands.set(id, { id, name, group, run, ...opts })
}

export const V = () => docState.activeView()
export const run = cmd => () => {
  const v = V()
  return cmd(v.state, v.dispatch, v)
}
export const markActive = (state, type) => {
  const { from, $from, to, empty } = state.selection
  if (empty) return !!type.isInSet(state.storedMarks || $from.marks())
  return state.doc.rangeHasMark(from, to, type)
}
