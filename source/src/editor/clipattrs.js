// @ts-check
// העתקה והדבקה בלי איבוד עיצוב. הלוח הוא HTML, וה־HTML של הסכמה מראה רק חלק ממאפייני הפסקה, הרשימה והטבלה.
// לכן לכל בלוק מועתק מצורפים המאפיינים שנקבעו בו (data-ky), וההדבקה קוראת אותם. התצוגה בעורך ובעימוד לא משתנה,
// ותוכנות אחרות מתעלמות מהתוספת.
import { DOMParser, DOMSerializer } from 'prosemirror-model'
import { schema } from '../doc/schema.js'

const ATTR = 'data-ky'
// מחושב מחדש בחיבור היעד
const SKIP = new Set(['id', 'wl'])
const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b)

/** המאפיינים ששונים מברירת המחדל @param {import('prosemirror-model').Node} node */
function setAttrs(node) {
  /** @type {Record<string, any>} */
  const out = {}
  for (const [name, spec] of Object.entries(node.type.spec.attrs || {}))
    if (!SKIP.has(name) && !same(node.attrs[name], spec.default)) out[name] = node.attrs[name]
  return Object.keys(out).length ? out : null
}

function withAttrs(toDOM) {
  return node => {
    const spec = toDOM(node),
      attrs = node.isBlock && !node.isLeaf && setAttrs(node)
    if (!attrs || !Array.isArray(spec)) return spec
    const kept = { [ATTR]: JSON.stringify([node.type.name, attrs]) }
    const [tag, first, ...rest] = spec
    const has = first && typeof first === 'object' && !Array.isArray(first) && first.nodeType == null
    return has ? [tag, { ...first, ...kept }, ...rest] : [tag, kept, ...spec.slice(1)]
  }
}

// הערכים מגיעים ל־style של האלמנט, והלוח פתוח גם לדפי אינטרנט: ערך שיכול להוסיף כללי CSS נשאר בחוץ
const RISKY = /[{}<>]|url\s*\(|expression|@import/i
const unsafe = value =>
  value && typeof value === 'object'
    ? Object.values(value).some(unsafe)
    : typeof value === 'string' && RISKY.test(value)

/** המאפיינים שצורפו לאלמנט, רק אלה שהסכמה מכירה */
function readAttrs(dom, name) {
  const raw = dom.getAttribute?.(ATTR)
  if (!raw) return null
  try {
    const [type, attrs] = JSON.parse(raw)
    const known = schema.nodes[type]?.spec.attrs
    if (type !== name || !known || !attrs || typeof attrs !== 'object') return null
    return Object.fromEntries(
      Object.entries(attrs).filter(([key, value]) => Object.hasOwn(known, key) && !SKIP.has(key) && !unsafe(value))
    )
  } catch {
    return null
  }
}

function withKept(rule) {
  if (!rule.tag || !rule.node) return rule
  return {
    ...rule,
    getAttrs(dom) {
      const own = rule.getAttrs ? rule.getAttrs(dom) : rule.attrs || null
      if (own === false) return false
      const kept = readAttrs(dom, rule.node)
      return kept ? { ...own, ...kept } : own
    }
  }
}

const nodes = Object.fromEntries(
  Object.entries(DOMSerializer.nodesFromSchema(schema)).map(([name, toDOM]) => [name, withAttrs(toDOM)])
)

/** לכל עורך (גוף וביאורים): מאפיינים של EditorView */
export const clipboardProps = {
  clipboardSerializer: new DOMSerializer(nodes, DOMSerializer.marksFromSchema(schema)),
  clipboardParser: new DOMParser(schema, /** @type {any} */ (DOMParser).schemaRules(schema).map(withKept))
}
