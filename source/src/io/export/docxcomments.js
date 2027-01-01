// @ts-check
// הערות מגיה ל־Word: commentRangeStart לפני הטקסט המוערך, commentRangeEnd אחריו ומיד ריצה עם commentReference.
// הגוף ב־comments.xml, ובחלק commentsExtended.xml – מה טופל, ואיזו הערה היא תשובה לאיזו (כל תשובה היא ב־Word הערה
// על אותו טקסט). ההערות עצמן מ־meta.settings.comments (doc/comments.js).
import { commentsOf, commentEvents, initialsOf } from '../../doc/comments.js'

import { X } from './xmlesc.js' // עותק אחד שמסנן גם תווי בקרה
export const COMMENT_NS =
  'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"' +
  ' xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"' +
  ' xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml"' +
  ' xmlns:w15="http://schemas.microsoft.com/office/word/2012/wordml" mc:Ignorable="w14 w15"'
export const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
const TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.'
export const REF = '<w:rPr><w:rStyle w:val="CommentReference"/></w:rPr>'

// מזהה הפסקה האחרונה של ההערה: 8 ספרות הקס, גדול מאפס וקטן מ־80000000
export const paraId = number => (0x4b540000 + number).toString(16).toUpperCase()

export function commentXml(c, number) {
  const author = c.author || 'מגיה'
  const lines = String(c.text || '').split('\n')
  const paras = lines
    .map(
      (line, i) =>
        `<w:p${i === lines.length - 1 ? ` w14:paraId="${paraId(number)}"` : ''}><w:pPr><w:pStyle w:val="CommentText"/><w:bidi/></w:pPr>` +
        (i ? '' : `<w:r>${REF}<w:annotationRef/></w:r>`) +
        `<w:r><w:rPr><w:rtl/></w:rPr><w:t xml:space="preserve">${X(line)}</w:t></w:r></w:p>`
    )
    .join('')
  const date = c.date ? ` w:date="${X(String(c.date).replace(/\.\d+Z$/, 'Z'))}"` : ''
  return `<w:comment w:id="${number}" w:author="${X(author)}" w:initials="${X(c.initials || initialsOf(author))}"${date}>${paras}</w:comment>`
}

export function wordComments(doc, meta) {
  const list = commentsOf(meta)
  const byId = new Map(list.map(c => [c.id, c]))
  const ev = list.length ? commentEvents(doc) : new WeakMap()
  const num = new Map() // id של רושם → מספר Word
  const used = new Set()
  const n = id => {
    if (!num.has(id)) num.set(id, num.size)
    return num.get(id)
  }
  // ההערה, ואחריה התשובות שלה
  const thread = id => [id, ...(byId.get(id)?.replies || []).map(r => r.id)]
  const at = (block, off, kind) => (ev.get(block)?.get(off)?.[kind] || []).filter(id => byId.has(id)).flatMap(thread)
  const parts = () => {
    const threads = list.filter(c => used.has(c.id))
    const all = threads.flatMap(c => [c, ...(c.replies || [])])
    const state = threads.flatMap(c => {
      const done = `w15:done="${c.done ? 1 : 0}"`
      return [
        `<w15:commentEx w15:paraId="${paraId(n(c.id))}" ${done}/>`,
        ...(c.replies || []).map(
          r => `<w15:commentEx w15:paraId="${paraId(n(r.id))}" w15:paraIdParent="${paraId(n(c.id))}" ${done}/>`
        )
      ]
    })
    return {
      'word/comments.xml': `${HEAD}<w:comments ${COMMENT_NS}>${all.map(c => commentXml(c, n(c.id))).join('')}</w:comments>`,
      'word/commentsExtended.xml': `${HEAD}<w15:commentsEx ${COMMENT_NS}>${state.join('')}</w15:commentsEx>`
    }
  }
  return {
    parts,
    // לפני ריצת הטקסט שבמיקום off בבלוק
    before: (block, off) =>
      at(block, off, 'starts')
        .map(id => `<w:commentRangeStart w:id="${n(id)}"/>`)
        .join(''),
    // אחרי אותה ריצה
    after: (block, off) =>
      at(block, off, 'ends')
        .map(id => {
          used.add(id)
          const k = n(id)
          return `<w:commentRangeEnd w:id="${k}"/><w:r>${REF}<w:commentReference w:id="${k}"/></w:r>`
        })
        .join(''),
    get included() {
      return list.filter(c => used.has(c.id)).map(c => ({ ...c, wordId: num.get(c.id) }))
    },
    get any() {
      return used.size > 0
    },
    contentType:
      `<Override PartName="/word/comments.xml" ContentType="${TYPE}comments+xml"/>` +
      `<Override PartName="/word/commentsExtended.xml" ContentType="${TYPE}commentsExtended+xml"/>`,
    rel:
      '<Relationship Id="rIdCmt" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/comments" Target="comments.xml"/>' +
      '<Relationship Id="rIdCmtEx" Type="http://schemas.microsoft.com/office/2011/relationships/commentsExtended" Target="commentsExtended.xml"/>'
  }
}
