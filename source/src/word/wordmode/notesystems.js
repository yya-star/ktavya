// @ts-check
// סגנונות ההערה של מסמך Word: כל סגנון של הערת שוליים הוא סוג הערות לעצמו, גם בשם שרושם לא מכיר. כל הסוגים נספרים יחד
// ועומדים יחד בתחתית הדף, כמו ב־Word, ולכן המסמך נראה אותו דבר

import { ensureSystemsAssigned } from '../../doc/model.js'

const OWN = /^(?:כתביא|רושם)\s*[–-]\s*(.+?)(?:\s*[–-]\s*ציון)?$/,
  MARK = ' – ציון'
/** סוג ההערות שכל סגנונות הערות השוליים מצטרפים אליו */
export const FOOT = 's4'

const attr = (el, name) => (el && [...el.attributes].find(a => a.localName === name)?.value) || ''
const child = (el, name) => el && [...el.children].find(c => c.localName === name)

/** @param {string} id @param {string} name */
const ownId = (id, name) => /^Ktavya(?:Note|Ref)_(\w+)$/.exec(id)?.[1] || (OWN.test(name) ? '-' : '')

/** השם שמוצג: "רושם – …" ו"כתביא – …" בלי הקידומת @param {string} name */
export const shownName = name => OWN.exec(name.trim())?.[1].trim() || name.trim()

/** @typedef {{ name: string, color: string, type: string }} Style */

/** הסגנונות שבקובץ, ומי מהם אינו אומר דבר על סוג ההערה: סגנונות ההערה הרגילים של Word וסגנון ברירת המחדל של המסמך
 * @param {Iterable<Element>} elements @param {(string | null | undefined)[]} regular
 * @returns {{ all: Map<string, Style>, plain: Set<string> }} */
export function noteStyles(elements, regular) {
  const all = new Map(),
    plain = new Set(['', ...regular.map(id => id || '')])
  for (const s of elements) {
    if (s.localName !== 'style') continue
    const id = attr(s, 'styleId'),
      color = attr(child(child(s, 'rPr'), 'color'), 'val')
    all.set(id, {
      name: attr(child(s, 'name'), 'val').trim(),
      color: /^[0-9a-f]{6}$/i.test(color) ? '#' + color.toLowerCase() : '',
      type: attr(s, 'type')
    })
    if (['1', 'true', 'on'].includes(attr(s, 'default'))) plain.add(id)
  }
  return { all, plain }
}

/** הסגנון שקובע את סוג ההערה: של הפסקה, ואם הוא רגיל – של הציון
 * @param {{ all: Map<string, Style>, plain: Set<string> }} styles @param {string | null} text @param {string | null} mark
 * @returns {string | undefined} */
export const decidingStyle = ({ all, plain }, text, mark) =>
  [text || '', mark || ''].find(id => !plain.has(id) && all.get(id)?.name)

/** @typedef {{ id: string, name: string, color: string, text: string, mark: string, own: string }} Kind
 * text, mark – מזהי הסגנונות; own – סגנון שרושם כתב: המזהה של הסוג שלו, או '-' כשנשאר רק השם */

/** סוגי ההערות בזמן הקריאה של המסמך */
export class NoteKinds {
  /** @type {Kind[]} */
  list = []
  /** @param {{ styleMap: Map<string, Element>, byName: (type: string, name: RegExp) => string | null }} WM */
  constructor(WM) {
    this.text = WM.byName('paragraph', /^footnote text$/i) || ''
    this.mark = WM.byName('character', /^footnote reference$/i) || ''
    this.styles = noteStyles(WM.styleMap.values(), [this.text, this.mark])
  }

  /** המזהה של הסוג @param {string | null} text @param {string | null} mark */
  of(text, mark) {
    const id = decidingStyle(this.styles, text, mark)
    if (!id) return FOOT
    const full = this.styles.all.get(id)?.name || '',
      name = shownName(full),
      found = this.list.find(k => k.name === name)
    return (found || this.#add(name, text, mark, ownId(id, full))).id
  }

  #add(name, text, mark, own) {
    const { all } = this.styles,
      kind = {
        id: 'f' + (this.list.length + 1),
        name,
        color: all.get(mark)?.color || all.get(text)?.color || '',
        text: text || this.text,
        mark: mark || this.mark,
        own
      }
    this.list.push(kind)
    return kind
  }

  /** גם הסוגים של רושם שעוד אין בהם הערה: סגנון פסקה "רושם – …" שיש לו סגנון ציון */
  finish() {
    const { all } = this.styles,
      names = new Map([...all].filter(([, s]) => s.type === 'character').map(([id, s]) => [s.name, id]))
    for (const [id, { name, type }] of all) {
      const mark = names.get(name + MARK)
      if (type === 'paragraph' && mark && OWN.test(name)) this.of(id, mark)
    }
    return this.list
  }
}

/** מוסיף למסמך את סוגי ההערות שלו, אחרי הערות השוליים הרגילות. series – נספרות יחד איתן
 * @param {any} meta @param {Kind[]} kinds */
export function addKinds(meta, kinds) {
  const at = meta.systems.findIndex(s => s.id === FOOT),
    last = Math.max(
      at,
      meta.systems.findLastIndex(s => s.word)
    )
  meta.systems.splice(
    last + 1,
    0,
    ...kinds.map(({ id, name, color, text, mark, own }) => ({
      ...JSON.parse(JSON.stringify(meta.systems[at])),
      ...{ id, name, key: '', series: FOOT, word: { text, mark, own } },
      ...(color && { color })
    }))
  )
  const ids = kinds.map(k => k.id)
  for (const s of meta.layout.sections) if (s.systems.includes(FOOT)) s.systems.push(...ids)
}

/** המסמך כמו בחיבור של רושם: הערה בסגנון "רושם – …" עוברת לסוג שלה, והערה בסגנון זר להערות השוליים הרגילות
 * @param {any} doc @param {any} meta */
export function plainKinds(doc, meta) {
  const kinds = meta.systems.filter(s => s.word),
    to = new Map()
  if (!kinds.length) return doc
  meta.systems = meta.systems.filter(s => !s.word)
  for (const s of meta.layout.sections) s.systems = s.systems.filter(id => !kinds.some(k => k.id === id))
  const used = new Set()
  doc.descendants(n => void (n.type.name === 'note' && used.add(n.attrs.sys)))
  for (const { series, word, ...kind } of kinds)
    to.set(kind.id, used.has(kind.id) && word.own ? ownSystem(kind, word.own, meta) : series)
  ensureSystemsAssigned(meta)
  const walk = node => {
    if (node.isText) return node
    const kids = node.children.map(walk),
      sys = node.type.name === 'note' && to.get(node.attrs.sys)
    if (!sys && kids.every((k, i) => k === node.child(i))) return node
    return node.type.create(sys ? { ...node.attrs, sys } : node.attrs, kids, node.marks)
  }
  return walk(doc)
}

// הסוג של רושם שהסגנון נכתב ממנו: לפי המזהה, לפי השם, ואם אין כזה – סוג חדש
function ownSystem(kind, own, meta) {
  const found =
    meta.systems.find(s => s.id.replace(/[^A-Za-z0-9]/g, '') === own) || meta.systems.find(s => s.name === kind.name)
  if (found) return found.id
  let n = 7
  while (meta.systems.some(s => s.id === 's' + n)) n++
  meta.systems.push({ ...kind, id: 's' + n })
  return 's' + n
}
