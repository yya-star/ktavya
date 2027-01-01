// @ts-check
// הערות מגיה במסמך Word פתוח: בשמירה נכתב רק מה שהשתנה – הערה או תשובה חדשה, טקסט שנערך, "טופל" ומחיקה. שאר ההערות,
// עם כל מה שרושם לא מציג בהן, נשארות כמו שהיו. המצב בפתיחה שמור ב־wordPkg.comments ‏(io/docx/comments.js origin)
import { strToU8 } from 'fflate'
import { commentEvents, commentsOf } from '../../doc/comments.js'
import { readComments } from '../../io/docx/comments.js'
import { COMMENT_NS, HEAD, REF, commentXml, paraId } from '../../io/export/docxcomments.js'
import { insertInContent } from './contentPatch.js'

const FILE = 'word/comments.xml',
  EXTENDED = 'word/commentsExtended.xml',
  TEXT_PARTS = ['word/document.xml', 'word/footnotes.xml', 'word/endnotes.xml']
const W14 = 'http://schemas.microsoft.com/office/word/2010/wordml',
  W15 = 'http://schemas.microsoft.com/office/word/2012/wordml'
const TYPES = 'application/vnd.openxmlformats-officedocument.wordprocessingml.',
  REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/comments',
  REL_EXTENDED = 'http://schemas.microsoft.com/office/2011/relationships/commentsExtended'

const rangeStart = num => `<w:commentRangeStart w:id="${num}"/>`
const rangeEnd = num => `<w:commentRangeEnd w:id="${num}"/><w:r>${REF}<w:commentReference w:id="${num}"/></w:r>`
const element = (name, num) => new RegExp(`<w:${name}\\b[^>]*\\bw:id="${num}"[^>]*?(?:/>|></w:${name}>)`, 'g')
const parse = xml => new DOMParser().parseFromString(xml, 'application/xml')
const write = dom => HEAD + new XMLSerializer().serializeToString(dom.documentElement)

export class CommentPatch {
  /** @param {any} doc @param {any} meta @param {any} pkg
   * @param {{ files: Record<string, Uint8Array>, text: (name: string) => string | null, root: string, read: any }} io */
  constructor(doc, meta, pkg, io) {
    this.files = io.files
    this.text = io.text
    this.root = io.root
    this.read = io.read
    this.tracked = !!meta.word.tracked
    this.doc = doc
    this.live = commentsOf(meta)
    /** @type {Record<string, { num: string, text: string, done?: boolean }> | undefined} */
    this.origin = pkg.comments
  }

  async ready() {
    // בטיוטה מגרסה שבה ההערות היו לקריאה בלבד אין רישום, וההערות שבה הן אלה שבקובץ
    if (!this.origin) {
      const reader = await readComments(this.read, { settings: { comments: this.live } }),
        ids = new Set(this.live.flatMap(c => [c.id, ...(c.replies || []).map(r => r.id)]))
      this.origin = Object.fromEntries(
        [...(reader?.numbers || [])]
          .filter(([id]) => ids.has(id))
          .map(([id, num]) => [id, { num, text: null, done: null }])
      )
    }
    const taken = [...(this.text(FILE) || '').matchAll(/<w:comment\b[^>]*\bw:id="(\d+)"/g)].map(m => +m[1])
    this.next = Math.max(-1, ...taken) + 1
    /** @type {Map<string, string | number>} */
    this.numbers = new Map(Object.entries(this.origin).map(([id, c]) => [id, c.num]))
    this.fresh = new Map(this.live.filter(c => !this.origin[c.id]).map(c => [c.id, c]))
    this.events = this.fresh.size ? commentEvents(this.doc, { noteAsText: true }) : new WeakMap()
    /** מה שעוד לא נכתב מכל הערה חדשה, ואחרי איזו פסקה הוא היה צריך להיכתב @type {Map<string, { missing: Set<string>, after: number }>} */
    this.waiting = new Map()
    /** @type {Map<any, number>} */
    this.order = new Map()
    if (this.fresh.size) {
      this.doc.descendants(n => {
        if (n.isTextblock) this.order.set(n, this.order.size)
        return !n.isTextblock
      })
      for (const id of this.fresh.keys())
        this.waiting.set(id, { missing: new Set(['starts', 'ends']), after: Infinity })
      for (const [n, i] of this.order)
        for (const { ends } of this.events.get(n)?.values() || [])
          for (const id of ends) if (this.waiting.has(id)) this.waiting.get(id).after = i
    }
    return this
  }

  /** @param {string} id @returns {string | number} */
  number(id) {
    if (!this.numbers.has(id)) this.numbers.set(id, this.next++)
    return this.numbers.get(id)
  }

  /** הערה חדשה והתשובות שלה @param {string} id @param {(num: string | number) => string} wrap */
  thread(id, wrap) {
    const c = this.fresh.get(id)
    return [c, ...(c.replies || [])].map(x => wrap(this.number(x.id))).join('')
  }

  /** הערות שהפסקה שלהן לא נכתבה כפסקה (למשל שורה בטבלה מורכבת) נכתבות בפסקה הבאה, ולא נעלמות
   * @param {number} [now] המקום של הפסקה שנכתבת */
  late(now = Infinity) {
    let xml = ''
    for (const [id, { missing, after }] of this.waiting) {
      if (!missing.size || (after >= now && now !== Infinity)) continue
      if (missing.has('starts')) xml += this.thread(id, rangeStart)
      xml += this.thread(id, rangeEnd)
      missing.clear()
    }
    return xml
  }

  /** הטווחים של הערות חדשות, בפסקה שנכתבה @param {string} xml @param {any} node @param {number} head סוף מאפייני הפסקה */
  place(xml, node, head) {
    if (!this.fresh.size || !xml.endsWith('</w:p>')) return xml
    const made = this.ranges(xml, node, head),
      late = this.late(this.order.get(node) ?? 0),
      from = head || made.indexOf('>') + 1
    return late ? made.slice(0, from) + late + made.slice(from) : made
  }
  /** @param {string} xml @param {any} node @param {number} head */
  ranges(xml, node, head) {
    const events = this.events.get(node)
    if (!events) return xml
    const marks = []
    for (const [off, { starts, ends }] of events) {
      const at = (ids, offset, wrap, end) => {
        for (const id of ids) {
          if (!this.fresh.has(id)) continue
          this.waiting.get(id).missing.delete(end ? 'ends' : 'starts')
          marks.push({ at: offset, xml: this.thread(id, wrap), end })
        }
      }
      at(starts, off, rangeStart, false)
      at(ends, off + node.childAfter(off).node.nodeSize, rangeEnd, true)
    }
    if (!marks.length) return xml
    const made = insertInContent(xml, node, this.root, marks, this.tracked)
    if (made) return made
    const all = end =>
        marks
          .filter(m => m.end === end)
          .map(m => m.xml)
          .join(''),
      from = head || xml.indexOf('>') + 1
    return xml.slice(0, from) + all(false) + xml.slice(from, -6) + all(true) + '</w:p>'
  }

  /** אחרי שהמסמך נכתב: קובצי ההערות, והטווחים של מה שנמחק ושל תשובות חדשות */
  finish() {
    const late = this.fresh.size ? this.late() : ''
    if (late)
      this.edit(
        x => {
          const at = x.lastIndexOf('</w:p>', x.lastIndexOf('</w:body>'))
          return at < 0 ? x : x.slice(0, at) + late + x.slice(at)
        },
        TEXT_PARTS.slice(0, 1)
      )
    const entries = this.live.flatMap(c => [
      { c, root: c, was: this.origin[c.id] },
      ...(c.replies || []).map(r => ({ c: r, root: c, was: this.origin[r.id] }))
    ])
    const ids = new Set(entries.map(e => e.c.id))
    const gone = Object.entries(this.origin).filter(([id]) => !ids.has(id)),
      added = entries.filter(e => !e.was),
      edited = entries.filter(e => e.was && e.was.text != null && e.was.text !== e.c.text),
      // "טופל" הוא של השיחה כולה, ורשום בהערה הראשונה
      marked = entries.filter(e => e.was && e.was.done != null && !!e.was.done !== !!e.root.done && e.c === e.root)
    if (!gone.length && !added.length && !edited.length && !marked.length) return
    this.openParts()
    for (const [, { num }] of gone) this.remove(num)
    for (const { c } of edited) this.rewrite(c)
    for (const { c, root } of added) {
      this.comments.documentElement.append(this.commentElement(c))
      if (this.origin[root.id]) this.reply(this.number(root.id), this.number(c.id))
      this.state(c, root)
    }
    for (const { c } of marked) this.state(c, c)
    this.files[FILE] = strToU8(write(this.comments))
    this.files[EXTENDED] = strToU8(write(this.extended))
  }

  openParts() {
    const add = (name, type, rel, id) => {
      const types = '[Content_Types].xml',
        rels = 'word/_rels/document.xml.rels'
      this.files[types] = strToU8(
        this.text(types).replace(
          '</Types>',
          `<Override PartName="/${name}" ContentType="${TYPES}${type}+xml"/></Types>`
        )
      )
      const none =
          '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>',
        target = name.replace('word/', '')
      this.files[rels] = strToU8(
        (this.text(rels) || HEAD + none)
          .replace(/(<Relationships\b[^>]*)\/>/, '$1></Relationships>')
          .replace('</Relationships>', `<Relationship Id="${id}" Type="${rel}" Target="${target}"/></Relationships>`)
      )
    }
    const comments = this.text(FILE),
      extended = this.text(EXTENDED)
    if (!comments) add(FILE, 'comments', REL, 'rIdKtavyaComments')
    if (!extended) add(EXTENDED, 'commentsExtended', REL_EXTENDED, 'rIdKtavyaCommentsEx')
    this.comments = parse(comments || `<w:comments ${COMMENT_NS}></w:comments>`)
    this.extended = parse(extended || `<w15:commentsEx ${COMMENT_NS}></w15:commentsEx>`)
  }

  /** @param {string | number} num @returns {Element | undefined} */
  find(num) {
    return [...this.comments.documentElement.children].find(x => x.getAttributeNS(x.namespaceURI, 'id') === String(num))
  }
  /** @param {any} c */
  commentElement(c) {
    const xml = `<w:comments ${COMMENT_NS}>${commentXml(c, this.number(c.id))}</w:comments>`
    return this.comments.importNode(parse(xml).documentElement.firstElementChild, true)
  }

  /** מזהה הפסקה האחרונה של הערה. בקובץ ישן הוא חסר, ומתווסף @param {string | number} num */
  key(num) {
    const last = this.find(num)?.lastElementChild
    if (!last) return ''
    if (!last.getAttributeNS(W14, 'paraId')) last.setAttributeNS(W14, 'w14:paraId', paraId(+num))
    return last.getAttributeNS(W14, 'paraId')
  }
  /** @param {string} key */
  stateOf(key) {
    return [...this.extended.documentElement.children].find(x => x.getAttributeNS(W15, 'paraId') === key)
  }
  /** "טופל", ולאיזו הערה התשובה שייכת @param {any} c @param {any} root */
  state(c, root) {
    const key = this.key(this.number(c.id))
    let entry = this.stateOf(key)
    if (!entry) {
      entry = this.extended.createElementNS(W15, 'w15:commentEx')
      entry.setAttributeNS(W15, 'w15:paraId', key)
      this.extended.documentElement.append(entry)
    }
    if (c !== root) {
      this.state(root, root)
      entry.setAttributeNS(W15, 'w15:paraIdParent', this.key(this.number(root.id)))
    }
    entry.setAttributeNS(W15, 'w15:done', root.done ? '1' : '0')
  }

  /** הטקסט של הערה שנערכה. שאר המאפיינים שלה נשארים @param {any} c */
  rewrite(c) {
    const num = this.number(c.id),
      old = this.find(num)
    if (!old) return
    const key = old.lastElementChild?.getAttributeNS(W14, 'paraId')
    old.replaceChildren(...this.commentElement(c).children)
    if (key) old.lastElementChild.setAttributeNS(W14, 'w14:paraId', key)
  }

  /** @param {string} num */
  remove(num) {
    const old = this.find(num),
      key = old?.lastElementChild?.getAttributeNS(W14, 'paraId')
    old?.remove()
    if (key) this.stateOf(key)?.remove()
    const ref = `<w:commentReference\\b[^>]*\\bw:id="${num}"[^>]*?(?:/>|></w:commentReference>)`,
      run = new RegExp(`<w:r(?: [^>]*)?>(?:<w:rPr>(?:(?!</w:rPr>)[\\s\\S])*</w:rPr>)?${ref}</w:r>`, 'g')
    this.edit(x =>
      x
        .replace(run, '')
        .replace(new RegExp(ref, 'g'), '')
        .replace(element('commentRangeStart', num), '')
        .replace(element('commentRangeEnd', num), '')
    )
  }

  /** תשובה היא ב־Word הערה על אותו טקסט @param {string | number} to @param {string | number} num */
  reply(to, num) {
    this.edit(x =>
      x
        .replace(element('commentRangeStart', to), m => m + rangeStart(num))
        .replace(
          new RegExp(`${element('commentReference', to).source}(?:(?!</w:r>)[\\s\\S])*</w:r>`, 'g'),
          m => m + rangeEnd(num)
        )
    )
  }

  /** @param {(xml: string) => string} change @param {string[]} [names] */
  edit(change, names = TEXT_PARTS) {
    for (const name of names) {
      const xml = this.text(name)
      if (!xml) continue
      const next = change(xml)
      if (next !== xml) this.files[name] = strToU8(next)
    }
  }
}
