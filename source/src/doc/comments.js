// @ts-check
// הערות מגיה כמו ב־Word. הטקסט המוערך מסומן ב־mark comment {id}; גוף ההערה ב־meta.settings.comments:
// [{ id, author, date (ISO), text, done }]. כך ההערה נשמרת בחיבור, נכנסת להיסטוריית הביטול (שינוי meta), ולא משפיעה על העימוד.
// חלון – ui/dialogs/comments.js; ייצוא/קריאה ל־Word (comments.xml, commentRangeStart/End, commentReference) – io/export/docxcomments.js, io/docx/comments.js.

export const commentsOf = meta => (Array.isArray(meta?.settings?.comments) ? meta.settings.comments : [])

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
