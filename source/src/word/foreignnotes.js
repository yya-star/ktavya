// @ts-check
// מסמך Word שהופך לחיבור: הערות בסגנון שאינו של Word ואינו של רושם. הכותב בוחר אם כל סגנון הוא סוג הערות לעצמו או חלק מסוג קיים
import { defaultSystems, ensureSystemsAssigned } from '../doc/model.js'
import { decidingStyle, FOOT, noteStyles, shownName } from './wordmode/notesystems.js'

/** @typedef {{ name: string, color: string, notes: string[] }} Foreign notes – מזהי ההערות */
/** @typedef {Record<string, string>} Choice שם הסגנון ← שם הסוג. שם ריק – סוג חדש בשם הסגנון */

/** הסגנונות הזרים בזמן הקריאה של קובץ לחיבור. הזיהוי הוא של notesystems.js */
export class ForeignNotes {
  /** @type {Foreign[]} */
  list = []
  /** @param {Map<string, Element>} styleMap */
  constructor(styleMap) {
    const { all } = noteStyles(styleMap.values(), []),
      regular = [...all].filter(([, s]) => /^footnote (?:text|reference)$/i.test(s.name)).map(([id]) => id)
    this.styles = noteStyles(styleMap.values(), regular)
  }
  /** @param {string} id מזהה ההערה @param {string | null} text @param {string | null} mark */
  see(id, text, mark) {
    const style = decidingStyle(this.styles, text, mark)
    if (!style) return
    const { all } = this.styles,
      name = shownName(all.get(style)?.name || '')
    let found = this.list.find(f => f.name === name)
    if (!found)
      this.list.push((found = { name, color: all.get(mark || '')?.color || all.get(style)?.color || '', notes: [] }))
    found.notes.push(id)
  }
}

/** הסגנונות הזרים של מסמך Word פתוח, לפני ההמרה @param {any} doc @param {any} meta @returns {Foreign[]} */
export function foreignOf(doc, meta) {
  const found = new Map(
    meta.systems.filter(s => s.word && !s.word.own).map(({ id, name, color }) => [id, { name, color, notes: [] }])
  )
  doc.descendants(n => void (n.type.name === 'note' && found.get(n.attrs.sys)?.notes.push(n.attrs.id)))
  return [...found.values()].filter(f => f.notes.length)
}

/** ההערות עוברות לסוגים שנבחרו. meta – של החיבור החדש, והוא מתעדכן
 * @param {any} doc @param {any} meta @param {Foreign[]} found @param {Choice} choice */
export function placeForeign(doc, meta, found, choice) {
  const to = new Map()
  for (const { name, color, notes } of found) {
    const sys = choice[name] ? meta.systems.find(s => s.name === choice[name])?.id : newSystem(meta, name, color)
    if (sys) for (const id of notes) to.set(id, sys)
  }
  if (!to.size) return doc
  const walk = node => {
    if (node.isText) return node
    const kids = node.children.map(walk),
      sys = node.type.name === 'note' && to.get(node.attrs.id)
    if (!sys && kids.every((k, i) => k === node.child(i))) return node
    return node.type.create(sys ? { ...node.attrs, sys } : node.attrs, kids, node.marks)
  }
  return walk(doc)
}

/** סוג הערות חדש בתחתית העמוד, כמו הערות השוליים @param {any} meta @param {string} name @param {string} [color] */
export function newSystem(meta, name, color) {
  const base = meta.systems.find(s => s.id === FOOT) || defaultSystems().find(s => s.id === FOOT)
  let n = 7
  while (meta.systems.some(s => s.id === 's' + n)) n++
  const { spare, ...kind } = JSON.parse(JSON.stringify(base))
  meta.systems.push({ ...kind, id: 's' + n, name, key: '', role: 'other', nameSet: true, ...(color && { color }) })
  ensureSystemsAssigned(meta)
  return 's' + n
}
