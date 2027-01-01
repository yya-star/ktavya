// @ts-check
// קריאת הערות מ־Word (comments.xml + commentRangeStart/End) להערות מגיה של רושם (doc/comments.js).
// מעבר מקדים רושם לכל w:r שבתוך טווח הערה את מספרי ההערות (בלי לגעת ב־XML), והקריאה הרגילה של הריצה מוסיפה את ה־mark.
// מה טופל, ואיזו הערה היא תשובה לאיזו – ב־commentsExtended.xml, לפי מזהה הפסקה האחרונה של ההערה.
// אם הקובץ יצא מרושם (ktMeta), הערה עם אותו מחבר ואותו טקסט מקבלת בחזרה את המזהה ואת סימון "טופל" שלה.
import { schema } from '../../doc/schema.js'
import { newId } from '../../util.js'
import { attr, word } from './parts.js'

const W14 = 'http://schemas.microsoft.com/office/word/2010/wordml'
const W15 = 'http://schemas.microsoft.com/office/word/2012/wordml'
const paraIdOf = p => p?.getAttributeNS(W14, 'paraId') || ''

/** @returns {Promise<Map<string, {done: boolean, parent: string}>>} */
async function readThreads(read) {
  const root = await read('word/commentsExtended.xml').catch(() => null)
  const out = new Map()
  for (const x of root ? Array.from(root.children) : [])
    out.set(x.getAttributeNS(W15, 'paraId'), {
      done: /^(1|true|on)$/.test(x.getAttributeNS(W15, 'done') || ''),
      parent: x.getAttributeNS(W15, 'paraIdParent') || ''
    })
  return out
}

export async function readComments(read, ktMeta) {
  const root = await read('word/comments.xml').catch(() => null)
  const byNum = new Map()
  if (!root) return null
  /** @type {Map<string, string>} */
  const byPara = new Map(),
    /** @type {[string, string][]} */
    parents = [],
    /** @type {Map<string, string>} מזהה של רושם ← המספר בקובץ */
    numbers = new Map()
  const old = (Array.isArray(ktMeta?.settings?.comments) ? ktMeta.settings.comments : []).flatMap(c => [
    c,
    ...(c.replies || [])
  ])
  const consumed = new Set()
  const threads = await readThreads(read)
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
    const para = paraIdOf(paras.at(-1)),
      thread = threads.get(para)
    byNum.set(attr(c, 'id'), {
      id: prev?.id || newId('c'),
      author: author === 'מגיה' && !prev?.author ? '' : author,
      date: date || prev?.date || '',
      text,
      done: thread ? thread.done : !!prev?.done
    })
    numbers.set(byNum.get(attr(c, 'id')).id, attr(c, 'id'))
    if (para) byPara.set(para, attr(c, 'id'))
    if (thread?.parent) parents.push([attr(c, 'id'), thread.parent])
  }
  // תשובה נכנסת להערה שהיא תשובה לה, והטקסט שלה מסומן בהערה עצמה
  for (const [number, parentPara] of parents) {
    const { done, ...reply } = byNum.get(number),
      parent = byNum.get(byPara.get(parentPara))
    if (!parent) continue
    ;(parent.replies ||= []).push(reply)
    byNum.set(number, parent)
  }
  return new CommentReader(byNum, numbers)
}

class CommentReader {
  constructor(byNum, numbers) {
    this.byNum = byNum
    this.numbers = numbers
    this.used = new Set()
    /** @type {WeakMap<Element, string[]>} */
    this.runs = new WeakMap()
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
          if (open.size) this.runs.set(c, [...open])
        } else walk(c)
      }
    }
    walk(root)
  }
  marks(run, marks) {
    for (const n of this.runs.get(run) || []) {
      const c = this.byNum.get(n)
      if (!c) continue
      this.used.add(n)
      marks = schema.marks.comment.create({ id: c.id }).addToSet(marks)
    }
    return marks
  }
  /** ההערות כמו שהן בקובץ, כדי שבשמירה ייכתב רק מה שהשתנה (word/wordmode/commentPatch.js)
   * @returns {Record<string, { num: string, text: string, done?: boolean }>} */
  origin() {
    return Object.fromEntries(
      this.list()
        .flatMap(c => [c, ...(c.replies || [])])
        .map(c => [c.id, { num: this.numbers.get(c.id), text: c.text, done: c.done }])
    )
  }
  list() {
    return [...new Set([...this.byNum].filter(([n]) => this.used.has(n)).map(([, c]) => c))]
  }
}
