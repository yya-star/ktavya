// פסקאות כפי שתוסף רואה אותן: מפתח קבוע (מזהה הפסקה) וטקסט שבו כל רכיב שאינו טקסט (ציון ביאור, תמונה)
// הוא תו אחד – U+FFFC. כך מיקום בטקסט שהתוסף מחשב מתורגם בדיוק למיקום בחיבור.
const OBJ = '￼'

export function paraText(node) {
  let s = ''
  node.forEach(ch => (s += ch.isText ? ch.text : OBJ))
  return s
}

/** כל הפסקאות של החיבור (גם בתוך רשימות וטבלאות), לפי הסדר. המפתח – מזהה הפסקה; בלי מזהה או מזהה כפול
 * (למשל בחיבור שנפתח ועוד לא נערך) – לפי המיקום */
export function paragraphs(doc) {
  const out = [],
    seen = new Set()
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true
    const id = node.attrs.id
    out.push({ key: id && !seen.has(id) ? id : 'p' + pos, node, pos })
    if (id) seen.add(id)
    return false
  })
  return out
}

export function findPara(doc, key) {
  if (typeof key !== 'string') return null
  return paragraphs(doc).find(p => p.key === key) || null
}

/** מיקום בטקסט של הפסקה → מיקום בחיבור */
export function posAt(para, offset) {
  let pos = para.pos + 1,
    left = offset
  let done = false
  para.node.forEach(ch => {
    if (done) return
    const len = ch.isText ? ch.text.length : 1
    if (left <= len) {
      pos += ch.isText ? left : left ? ch.nodeSize : 0
      done = true
    } else {
      left -= len
      pos += ch.nodeSize
    }
  })
  if (!done && left > 0) throw Error('המיקום חורג מהפסקה')
  return pos
}

/** מיקום בחיבור → { para, offset } (או null מחוץ לפסקה) */
export function offsetAt(doc, pos) {
  const $p = doc.resolve(pos)
  if (!$p.parent.isTextblock) return null
  const start = $p.start()
  let offset = 0,
    at = start
  $p.parent.forEach(ch => {
    if (at >= pos) return
    offset += ch.isText ? Math.min(ch.text.length, pos - at) : 1
    at += ch.nodeSize
  })
  const para = paragraphs(doc).find(p => p.pos === start - 1)
  return para ? { para: para.key, offset } : null
}

/** הפסקאות שהשתנו בין שני מצבים של החיבור (null – יותר מדי, לסרוק הכול) */
export function changedParas(before, after) {
  const start = after.content.findDiffStart(before.content)
  if (start == null) return []
  const end = after.content.findDiffEnd(before.content)
  const to = Math.max(start, end ? end.a : after.content.size)
  const keys = paragraphs(after)
    .filter(p => p.pos + p.node.nodeSize >= start && p.pos <= to)
    .map(p => p.key)
  return keys.length > 300 ? null : keys
}
