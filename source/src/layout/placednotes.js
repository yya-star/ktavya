// @ts-check
// הערה שאין לה מקום בעימוד – הסוג שלה אינו ברשימת הסוגים, או שאינו באף מדור – מעומדת עם הערות השוליים. בלי זה היא הייתה
// נעלמת מהעמודים ומההדפסה בלי הודעה. מדור שהוסתר בכוונה ובירורים פרטיים נשארים מוסתרים
import { ensureSystemsAssigned } from '../doc/model.js'

/** @typedef {import('prosemirror-model').Node} Node */
const FOOT = 's4'

/** סוגי ההערות שבכל פסקה. פסקה שלא השתנתה לא נסרקת שוב @type {WeakMap<Node, string[]>} */
const seen = new WeakMap()
/** @param {Node} block */
function kindsIn(block) {
  let got = seen.get(block)
  if (!got) {
    const ids = new Set()
    block.descendants(n => void (n.type.name === 'note' && ids.add(n.attrs.sys)))
    seen.set(block, (got = [...ids]))
  }
  return got
}

/** @param {Node} node @param {Set<string>} from @param {string} to @returns {Node} */
function moved(node, from, to) {
  if (node.isText || node.isLeaf) return node
  const kids = node.children.map(k => moved(k, from, to)),
    change = node.type.name === 'note' && from.has(node.attrs.sys)
  if (!change && kids.every((k, i) => k === node.child(i))) return node
  return node.type.create(change ? { ...node.attrs, sys: to } : node.attrs, kids, node.marks)
}

/** @param {Node} doc @param {any} meta @returns {{ doc: Node, meta: any }} אותם אובייקטים, כשלכל ההערות יש מקום */
export function placedNotes(doc, meta) {
  const used = new Set(doc.children.flatMap(kindsIn)),
    known = new Map(meta.systems.map(s => [s.id, s])),
    placed = new Set(meta.layout.sections.flatMap(s => s.systems)),
    unknown = new Set([...used].filter(id => !known.has(id))),
    homeless = [...used].filter(id => {
      const s = known.get(id)
      return s && !placed.has(id) && !s.nestedOnly && s.role !== 'review'
    })
  if (!unknown.size && !homeless.length) return { doc, meta }
  const shown = meta.layout.sections.filter(s => s.position !== 'hidden' && s.systems.length),
    home = shown.find(s => s.systems.includes(FOOT)) || shown.find(s => s.position === 'bottom') || shown[0]
  if (!home) {
    // אין אף מדור: לכל סוג המדור הרגיל שלו
    const own = { ...meta, layout: { ...meta.layout, sections: [...meta.layout.sections] } }
    ensureSystemsAssigned(own)
    return { doc, meta: own }
  }
  return {
    doc: unknown.size ? moved(doc, unknown, home.systems.includes(FOOT) ? FOOT : home.systems[0]) : doc,
    meta: !homeless.length
      ? meta
      : {
          ...meta,
          layout: {
            ...meta.layout,
            sections: meta.layout.sections.map(s => (s === home ? { ...s, systems: [...s.systems, ...homeless] } : s))
          }
        }
  }
}
