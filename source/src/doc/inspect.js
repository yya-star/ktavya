// @ts-check
// בדיקת מסמך לפני שליחה: מה יש בו שלא רואים או שלא מיועד לקורא, והסרה לפי בחירה. בלי ממשק – ui/dialogs/inspect.js.
import { commentsOf } from './comments.js'
import { propsOf } from './docprops.js'

/** @typedef {{ comments: number, hidden: number, queries: number, orphans: number, names: number }} Found */

const isHidden = node => node.isText && node.marks.some(m => m.type.name === 'hidden')
const isQuery = (node, meta) =>
  node.type.name === 'note' && meta.systems.find(s => s.id === node.attrs.sys)?.role === 'review'

/** כמה קטעים מוסתרים, וכמה בירורים */
function scan(doc, meta) {
  let hidden = 0,
    queries = 0
  doc.descendants((node, pos, parent, index) => {
    if (isQuery(node, meta)) queries++
    // קטע מוסתר בכמה עיצובים הוא קטע אחד
    if (isHidden(node) && !(index > 0 && isHidden(parent.child(index - 1)))) hidden++
    return true
  })
  return { hidden, queries }
}

/** השמות שנרשמו: מחבר החיבור, וכותבי ההערות */
export const namesIn = meta => [
  ...new Set([
    ...[propsOf(meta).author].filter(Boolean),
    ...commentsOf(meta)
      .flatMap(c => [c, ...(c.replies || [])])
      .map(c => c.author)
      .filter(Boolean)
  ])
]

/** @param {any} doc @param {any} meta @param {any[]} orphans @returns {Found} */
export const inspectDoc = (doc, meta, orphans) => ({
  comments: commentsOf(meta).length,
  ...scan(doc, meta),
  orphans: orphans.length,
  names: namesIn(meta).length
})

/** ההגדרות אחרי הניקוי (אותו אובייקט משתנה) @param {any} meta @param {Set<string>} parts */
export function cleanMeta(meta, parts) {
  if (parts.has('comments')) delete meta.settings.comments
  if (!parts.has('names')) return
  meta.settings.props = { ...propsOf(meta), author: undefined, anonymous: true }
  const nameless = ({ author, initials, ...c }) => ({ ...c, author: '' })
  if (meta.settings.comments && !meta.word)
    meta.settings.comments = meta.settings.comments.map(c => ({
      ...nameless(c),
      ...(c.replies ? { replies: c.replies.map(nameless) } : {})
    }))
}

/** שינויי הטקסט @param {any} tr @param {any} meta @param {Set<string>} parts */
export function cleanText(tr, meta, parts) {
  const { schema } = tr.doc.type
  /** @type {[number, number][]} */
  const cuts = []
  const gone = new Set()
  tr.doc.descendants((node, pos, parent) => {
    const end = pos + node.nodeSize
    if (parts.has('queries') && isQuery(node, meta)) {
      cuts.push([pos, end])
      gone.add(node.attrs.id)
      return false
    }
    // פסקה שכולה מוסתרת יורדת כולה
    const allHidden = parts.has('hidden') && node.isTextblock && node.childCount > 0 && node.children.every(isHidden)
    if (allHidden && parent.childCount > 1) {
      cuts.push([pos, end])
      return false
    }
    if (parts.has('hidden') && isHidden(node)) cuts.push([pos, end])
    return true
  })
  for (const [from, to] of cuts.reverse()) tr.delete(from, to)
  const size = () => tr.doc.content.size
  if (parts.has('comments')) tr.removeMark(0, size(), schema.marks.comment)
  for (const nid of gone) tr.removeMark(0, size(), schema.marks.anchor.create({ nid }))
  return tr.setMeta('explicitDelete', true)
}
