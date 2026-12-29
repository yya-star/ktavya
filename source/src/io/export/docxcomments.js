// @ts-check
// הערות מגיה ל־Word – comments.xml אמיתי: commentRangeStart לפני הטקסט המוערך, commentRangeEnd אחריו
// ומיד ריצה עם commentReference. ההערות עצמן מ־meta.settings.comments (doc/comments.js). הערה שסומנה "טופלה"
// נשמרת גם היא (Word מסמן "Resolved" רק ב־commentsExtended; כאן הסימון נשמר ב־customXml עם שאר ה־meta).
import { commentsOf, commentEvents } from '../../doc/comments.js'

import { X } from './xmlesc.js' // עותק אחד שמסנן גם תווי בקרה
const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'

export function wordComments(doc, meta) {
  const list = commentsOf(meta)
  const ev = list.length ? commentEvents(doc) : new WeakMap()
  const num = new Map() // id של רושם → מספר Word
  const used = new Set()
  const n = id => {
    if (!num.has(id)) num.set(id, num.size)
    return num.get(id)
  }
  const at = (block, off) => ev.get(block)?.get(off)
  return {
    // לפני ריצת הטקסט שבמיקום off בבלוק
    before(block, off) {
      const e = at(block, off)
      if (!e) return ''
      return e.starts.map(id => `<w:commentRangeStart w:id="${n(id)}"/>`).join('')
    },
    // אחרי אותה ריצה
    after(block, off) {
      const e = at(block, off)
      if (!e) return ''
      return e.ends
        .map(id => {
          used.add(id)
          const k = n(id)
          return `<w:commentRangeEnd w:id="${k}"/><w:r><w:rPr><w:rStyle w:val="CommentReference"/></w:rPr><w:commentReference w:id="${k}"/></w:r>`
        })
        .join('')
    },
    get included() {
      return list.filter(c => used.has(c.id)).map(c => ({ ...c, wordId: num.get(c.id) }))
    },
    get any() {
      return used.size > 0
    },
    xml() {
      const body = this.included
        .map(c => {
          const author = c.author || 'מגיה'
          const initials = author
            .split(/\s+/)
            .filter(Boolean)
            .map(w => w[0])
            .join('')
            .slice(0, 3)
          const paras = String(c.text || '')
            .split('\n')
            .map(
              (t, i) =>
                `<w:p><w:pPr><w:pStyle w:val="CommentText"/><w:bidi/></w:pPr>${i ? '' : '<w:r><w:rPr><w:rStyle w:val="CommentReference"/></w:rPr><w:annotationRef/></w:r>'}<w:r><w:rPr><w:rtl/></w:rPr><w:t xml:space="preserve">${X(t)}</w:t></w:r></w:p>`
            )
            .join('')
          return `<w:comment w:id="${n(c.id)}" w:author="${X(author)}" w:initials="${X(initials)}"${c.date ? ` w:date="${X(String(c.date).replace(/\.\d+Z$/, 'Z'))}"` : ''}>${paras}</w:comment>`
        })
        .join('')
      return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:comments ${NS}>${body}</w:comments>`
    },
    contentType:
      '<Override PartName="/word/comments.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.comments+xml"/>',
    rel: '<Relationship Id="rIdCmt" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/comments" Target="comments.xml"/>'
  }
}
