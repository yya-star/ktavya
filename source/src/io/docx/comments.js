// @ts-check
// קריאת הערות מ־Word (comments.xml + commentRangeStart/End) להערות מגיה של רושם (doc/comments.js).
// מעבר מקדים מסמן כל w:r שבתוך טווח הערה במאפיין data-ktc (מספרי ההערות), והקריאה הרגילה של הריצה מוסיפה את ה־mark.
// אם הקובץ יצא מרושם (ktMeta), הערה עם אותו מחבר ואותו טקסט מקבלת בחזרה את המזהה ואת סימון "טופל" שלה.
import { schema } from '../../doc/schema.js'
import { newId } from '../../util.js'
import { attr, word } from './parts.js'

export async function readComments(read, ktMeta) {
  const root = await read('word/comments.xml').catch(() => null)
  const byNum = new Map()
  if (!root) return null
  const old = Array.isArray(ktMeta?.settings?.comments) ? ktMeta.settings.comments : []
  const consumed = new Set()
  for (const c of Array.from(root.children).filter(n => word(n, 'comment'))) {
    const paras = Array.from(c.children).filter(n => word(n, 'p'))
    const text = paras
      .map(p =>
        Array.from(p.getElementsByTagNameNS(p.namespaceURI, 't'))
          .map(t => t.textContent)
          .join('')
      )
      .join('\n')
      .trim()
    const author = attr(c, 'author') || '',
      date = attr(c, 'date') || ''
    const matches = o =>
      o?.id && !consumed.has(o.id) && o.text?.trim() === text && (o.author || 'מגיה') === (author || 'מגיה')
    const prev =
      old.find(o => matches(o) && String(o.wordId) === attr(c, 'id')) ||
      old.find(o => matches(o) && o.wordId == null && date && o.date === date) ||
      old.find(o => matches(o) && o.wordId == null)
    if (prev) consumed.add(prev.id)
    byNum.set(attr(c, 'id'), {
      id: prev?.id || newId('c'),
      author: author === 'מגיה' && !prev?.author ? '' : author,
      date: date || prev?.date || '',
      text,
      done: !!prev?.done
    })
  }
  return new CommentReader(byNum)
}

class CommentReader {
  constructor(byNum) {
    this.byNum = byNum
    this.used = new Set()
  }
  // מעבר מקדים על חלק (גוף / הערות שוליים / סיום) לפי סדר המסמך
  tag(root) {
    if (!root) return
    const open = new Set()
    const walk = node => {
      for (const c of Array.from(node.children)) {
        if (word(c, 'commentRangeStart')) open.add(attr(c, 'id'))
        else if (word(c, 'commentRangeEnd')) open.delete(attr(c, 'id'))
        else if (word(c, 'r')) {
          if (open.size) c.setAttribute('data-ktc', [...open].join(' '))
        } else walk(c)
      }
    }
    walk(root)
  }
  marks(run, marks) {
    const ids = (run.getAttribute('data-ktc') || '').split(' ').filter(Boolean)
    for (const n of ids) {
      const c = this.byNum.get(n)
      if (!c) continue
      this.used.add(n)
      marks = schema.marks.comment.create({ id: c.id }).addToSet(marks)
    }
    return marks
  }
  list() {
    return [...this.byNum].filter(([n]) => this.used.has(n)).map(([, c]) => c)
  }
}
