// @ts-check
// הערות מגיה כמו ב־Word. הטקסט המוערך מסומן ב־mark comment {id}; גוף ההערה ב־meta.settings.comments:
// [{ id, author, date (ISO), text, done, replies: [{ id, author, date, text }] }]. כך ההערה נשמרת בחיבור, נכנסת להיסטוריית הביטול (שינוי meta), ולא משפיעה על העימוד.
// חלון – ui/dialogs/comments.js; ייצוא/קריאה ל־Word (comments.xml, commentRangeStart/End, commentReference) – io/export/docxcomments.js, io/docx/comments.js.

export const commentsOf = meta => (Array.isArray(meta?.settings?.comments) ? meta.settings.comments : [])

export const commentById = (meta, id) => commentsOf(meta).find(c => c.id === id) || null

/** ראשי התיבות של השם, כמו ש־Word קובע @param {string} name */
export const initialsOf = name =>
  String(name || '')
    .split(/\s+/)
    .filter(Boolean)
    .map(word => word[0])
    .join('')
    .slice(0, 3)

/** ההערות לפי הסדר שלהן בחיבור, עם הטווח של כל אחת; הערה שהטקסט שלה נמחק – בסוף, בלי טווח */
export function orderedComments(doc, meta) {
  const ranges = commentRanges(doc)
  const place = c => ranges.get(c.id)?.from ?? Infinity
  return commentsOf(meta)
    .map(comment => ({ comment, range: ranges.get(comment.id) || null, at: place(comment) }))
    .sort((a, b) => (a.at === b.at ? 0 : a.at - b.at))
}

/** הטקסט של הערות שטופלו מסומן בהיר (העורך והביאורים) */
export const doneCommentsCSS = meta => {
  const ids = commentsOf(meta).filter(c => c.done && /^[\w-]+$/.test(c.id))
  return ids.length
    ? '\n' +
        ids.map(c => `.ProseMirror .ky-cmt[data-cid="${c.id}"]`).join(',') +
        '{background:none;border-bottom:1px dotted #a0a0a0}'
    : ''
}

// טווחי ההערות במסמך: id → { from, to, text }
export function commentRanges(doc) {
  const out = new Map()
  doc.descendants((n, pos) => {
    if (!n.isText) return true
    for (const m of n.marks)
      if (m.type.name === 'comment' && m.attrs.id) {
        const r = out.get(m.attrs.id)
        if (!r) out.set(m.attrs.id, { from: pos, to: pos + n.nodeSize, text: n.text })
        else {
          r.to = pos + n.nodeSize
          if (r.text.length < 120) r.text += n.text
        }
      }
    return true
  })
  return out
}

// אירועי פתיחה/סגירה לכל קטע טקסט (לייצוא): WeakMap בלוק → Map(offset → { starts, ends })
export function commentEvents(doc) {
  const first = new Map(),
    last = new Map()
  doc.descendants(n => {
    if (!n.inlineContent) return true // גם בתוך ביאור (תוכן הביאור הוא תוכן שורה)
    n.forEach((c, off) => {
      if (!c.isText) return
      for (const m of c.marks)
        if (m.type.name === 'comment' && m.attrs.id) {
          if (!first.has(m.attrs.id)) first.set(m.attrs.id, [n, off])
          last.set(m.attrs.id, [n, off])
        }
    })
    return true
  })
  const ev = new WeakMap()
  const at = ([n, off]) => {
    if (!ev.has(n)) ev.set(n, new Map())
    const m = ev.get(n)
    if (!m.has(off)) m.set(off, { starts: [], ends: [] })
    return m.get(off)
  }
  for (const [id, p] of first) at(p).starts.push(id)
  for (const [id, p] of last) at(p).ends.push(id)
  return ev
}
