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

/**
 * אירועי פתיחה/סגירה לכל קטע טקסט (לייצוא): WeakMap בלוק → Map(offset → { starts, ends }).
 * הסימון חל גם על הטקסט של ביאור שבתוך הטווח, אבל הטווח עצמו נכתב במקום אחד: בגוף, וכשאין בו טקסט מסומן – בביאור הראשון
 * @param {any} doc @param {{ noteAsText?: boolean }} [opts] noteAsText – הערה שכולה בתוך ביאור חלה על הציון שלו
 */
export function commentEvents(doc, { noteAsText = false } = {}) {
  /** @type {Map<string, { depth: number, first: [any, number], last: [any, number] }>} */
  const spans = new Map()
  const mark = (c, depth, at) => {
    for (const { type, attrs } of c.marks) {
      if (type.name !== 'comment' || !attrs.id) continue
      const span = spans.get(attrs.id)
      if (!span || depth < span.depth) spans.set(attrs.id, { depth, first: at, last: at })
      else if (depth === span.depth && (!depth || span.last[0] === at[0])) span.last = at
    }
  }
  /** depth – בתוך כמה ביאורים; spot – הציון בגוף שהביאור שייך לו */
  const walk = (n, depth, spot) =>
    n.forEach((c, off) => {
      const at = /** @type {[any, number]} */ ([n, off])
      if (c.isText) mark(c, depth, spot || at)
      else if (!c.isLeaf)
        walk(c, n.inlineContent ? depth + 1 : depth, n.inlineContent && noteAsText ? spot || at : spot)
    })
  walk(doc, 0, null)
  const ev = new WeakMap()
  const at = ([n, off]) => {
    if (!ev.has(n)) ev.set(n, new Map())
    const m = ev.get(n)
    if (!m.has(off)) m.set(off, { starts: [], ends: [] })
    return m.get(off)
  }
  for (const [id, { first }] of spans) at(first).starts.push(id)
  for (const [id, { last }] of spans) at(last).ends.push(id)
  return ev
}
