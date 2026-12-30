// @ts-check
// מזהים במסמך המאוחד. המסמך שההגדרות והעיצוב באים ממנו שומר על המזהים שלו; בלוק מתאים במסמך האחר מקבל את אותו מזהה,
// ומה שמופיע פעמיים (נמחק במקום אחד ונוסף באחר) מקבל מזהה חדש. ההפניות, הקישורים, העוגנים והערות המגיה עוברים יחד עם המזהים.
import { Fragment } from 'prosemirror-model'
import { isPageField, PAGE_FIELD } from '../../doc/fieldids.js'
import { newId } from '../../util.js'

const REFS = { anchor: 'nid', link: 'to', comment: 'id' }
/** יעד של הפניה: סוג השדה והמזהה @param {string} to @returns {[string, string]} */
export const targetOf = to => (isPageField(to) ? [PAGE_FIELD, to.slice(PAGE_FIELD.length)] : ['', to])

/** @param {any} doc @param {Set<string>} [into] */
export function idsOf(doc, into = new Set()) {
  doc.descendants(node => void (node.attrs.id && into.add(node.attrs.id)))
  return into
}

/** המזהה החדש לכל מזהה שמשתנה @param {any} doc @param {Map<string, string>} known בלוקים שיש להם מתאים
 * @param {Set<string>} taken מזהים תפוסים; מה שנוסף כאן נכנס אליהם */
export function renames(doc, known, taken) {
  const out = new Map()
  doc.descendants(node => {
    const { id } = node.attrs
    if (!id || out.has(id)) return
    const next = known.get(id) || (taken.has(id) ? newId(node.type.name === 'note' ? 'n' : 'b') : id)
    if (!known.has(id)) taken.add(next)
    if (next !== id) out.set(id, next)
  })
  return out
}

/** @param {Map<string, string>} ids @param {Map<string, string>} systems סוגי ביאור שהמזהה שלהם אחר
 * @returns {<T>(node: T) => T} */
export function renamer(ids, systems) {
  if (!ids.size && !systems.size) return node => node
  const markOf = mark => {
    const key = REFS[mark.type.name],
      next = key && ids.get(mark.attrs[key])
    return next ? mark.type.create({ ...mark.attrs, [key]: next }) : mark
  }
  const walk = node => {
    const marks = node.marks.map(markOf),
      sameMarks = marks.every((mark, i) => mark === node.marks[i])
    if (node.isText) return sameMarks ? node : node.mark(marks)
    const attrs = attrsOf(node)
    const content = node.content.content.map(walk)
    if (attrs === node.attrs && sameMarks && content.every((child, i) => child === node.child(i))) return node
    return node.type.create(attrs, Fragment.fromArray(content), marks)
  }
  const attrsOf = node => {
    const { id, sys, to } = node.attrs,
      /** @type {Record<string, any>} */
      next = {}
    if (ids.has(id)) next.id = ids.get(id)
    if (node.type.name === 'note' && systems.has(sys)) next.sys = systems.get(sys)
    if (node.type.name === 'xref' && to) {
      const [field, target] = targetOf(to)
      if (ids.has(target)) next.to = field + ids.get(target)
    }
    return Object.keys(next).length ? { ...node.attrs, ...next } : node.attrs
  }
  return walk
}
