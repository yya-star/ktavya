// @ts-check
// קובץ Word שיוצא מרושם (יש בו הגדרות רושם שמורות): הייצוא כותב ל־Word גם מה שבא מהסגנון ומההגדרות,
// כי Word צריך לראות אותו – יישור ורווח אחרי לכל פסקה, הדגשה של הדיבור המתחיל, מקטע בטורים בתחילת החיבור.
// בקריאה חזרה מחזירים אותם להיות "לפי הסגנון", כדי שהחיבור יחזור כמו שנשמר: שינוי בסגנון ממשיך לחול על הפסקה,
// והדיבור המתחיל נשאר הגדרה (מתעדכנת כשעורכים) ולא הדגשה קבועה.
import { Fragment } from 'prosemirror-model'
import { styleOf, leadOf, leadLook, leadRange } from '../../editor/plugins.js'
import { bodyCols } from '../../doc/sections.js'

const ALIGN = { both: 'justify', justify: 'justify', right: 'right', left: 'left', center: 'center' }

/**
 * @param {any} meta הגדרות החיבור, כפי שנשמרו בקובץ
 * @param {import('prosemirror-model').Node} node
 */
function plainAttrs(meta, node) {
  const a = { ...node.attrs }
  const head = node.type.name === 'heading'
  const st = styleOf(meta, node)
  const align = (st && st.align) || (head ? (meta.styles.heading?.[a.level] || {}).align : 'justify')
  if (a.align && ALIGN[a.align] === ALIGN[align || 'justify']) a.align = null
  const after = st ? st.spaceAfter : 6
  if (a.spaceAfter != null && a.spaceAfter === after) a.spaceAfter = null
  return a
}

/** הדגשה שנכתבה ל־Word כקירוב לדיבור המתחיל – מוסרת, רושם מדגיש לפי ההגדרה
 * @param {any} meta @param {import('prosemirror-model').Node} node */
function dropLeadBold(meta, node) {
  const { n, until } = leadOf(meta, node)
  if (!leadLook(meta, node).bold) return node.content
  const r = leadRange(node, n, until)
  if (!r || r.to <= r.from) return node.content
  // בייצוא מודגש גם הרווח שאחרי המילים הפותחות
  let to = r.to
  while (to < node.content.size && /^\s$/.test(node.textBetween(to, to + 1))) to++
  r.to = to
  const out = []
  let pos = 0
  node.forEach(child => {
    const end = pos + child.nodeSize
    if (child.isText && pos < r.to && end > r.from) {
      const cut = [Math.max(r.from, pos) - pos, Math.min(r.to, end) - pos]
      const parts = [
        [0, cut[0]],
        [cut[0], cut[1]],
        [cut[1], child.nodeSize]
      ]
      for (const [i, [a, b]] of parts.entries()) {
        if (b <= a) continue
        const piece = child.cut(a, b)
        out.push(i === 1 ? piece.mark(piece.marks.filter(m => m.type.name !== 'bold')) : piece)
      }
    } else out.push(child)
    pos = end
  })
  // טקסט סמוך באותו עיצוב – צומת אחד, כמו בעורך
  const joined = []
  for (const c of out) {
    const prev = joined[joined.length - 1]
    if (prev?.isText && c.isText && prev.sameMarkup(c)) joined[joined.length - 1] = prev.withText(prev.text + c.text)
    else joined.push(c)
  }
  return Fragment.fromArray(joined)
}

/**
 * @param {import('prosemirror-model').Node} doc
 * @param {any} meta
 * @returns {import('prosemirror-model').Node}
 */
export function dropStyleEcho(doc, meta) {
  if (!meta?.styles?.para || !meta.settings) return doc
  /** @param {import('prosemirror-model').Node} node @returns {import('prosemirror-model').Node} */
  const fix = node => {
    if (node.type.name === 'paragraph' || node.type.name === 'heading') {
      const attrs = plainAttrs(meta, node)
      const plain = node.type.create(attrs, node.content, node.marks)
      return node.type.name === 'paragraph' ? node.type.create(attrs, dropLeadBold(meta, plain), node.marks) : plain
    }
    if (node.isLeaf || node.isTextblock) return node
    const kids = []
    node.forEach(c => kids.push(fix(c)))
    return node.copy(Fragment.fromArray(kids))
  }
  let out = fix(doc)
  // מקטע בטורים בתחילת החיבור – נכתב רק כדי ש־Word יציג את טורי הגוף
  const first = out.firstChild
  if (first?.type.name === 'section_break' && out.childCount > 1 && (first.attrs.cols || 1) === bodyCols(meta))
    out = out.copy(out.content.cut(first.nodeSize))
  return out
}
