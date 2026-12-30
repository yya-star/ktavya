// @ts-check
// קריאת קישורים, סימניות, הפניות, מפתח ותוכן עניינים מ־Word (הכתיבה – io/export/docx.js + docxrefs.js).
//   w:hyperlink r:id → קישור לכתובת;  w:hyperlink w:anchor → קישור פנימי (לפי הסימנייה)
//   סימנייה → יעד (המזהה של הבלוק או הביאור שבו היא); סימנייה בשם רגיל → סימנייה של המשתמש
//   שדות REF / NOTEREF / PAGEREF → הפניה צולבת; XE → ערך במפתח; INDEX → מפתח עניינים; TOC → תוכן עניינים או רשימת איורים;
//   SEQ → מספר של כיתוב; ADDIN של רושם → ציטוט ורשימת מקורות
// שדה מורכב (fldChar begin … separate … end) מומר קודם ל־w:fldSimple, כדי שהקריאה תטפל בשני הסוגים יחד.
import { schema } from '../../doc/schema.js'
import { fieldNode } from '../../doc/pagefield.js'
import { DOC_FIELD_TYPES, fieldFromInstr } from '../../doc/docfields.js'
import { newId } from '../../util.js'
import { listCaptions } from '../../doc/captions.js'
import { attr, child, word } from './parts.js'
import { readSeq } from './captions.js'
import { OWN_FIELD } from '../export/docxfields.js'
import { BLOCK_MARK } from '../export/docxtoc.js'
import { OWN_WORDS } from '../export/docxrefs.js'
import { citeStyle } from '../../doc/sources.js'
import { R_NS, W_NS } from '../ooxml.js'

const { cite: CITE, bib: BIB } = OWN_FIELD
const INLINE = new Set(['REF', 'NOTEREF', 'PAGEREF', 'XE', 'SEQ', 'PAGE', 'NUMPAGES', ...DOC_FIELD_TYPES, CITE]),
  BLOCK = new Set(['TOC', 'INDEX', BIB])
const fieldType = instr => {
  const [name = '', own] = String(instr).trim().split(/\s+/)
  return name.toUpperCase() === 'ADDIN' && own?.startsWith('KTAVYA_') ? own : name.toUpperCase()
}
const ownData = instr => {
  try {
    return JSON.parse(instr.slice(instr.indexOf('{')))
  } catch {
    return {}
  }
}
const isInternal = name => !name || name.startsWith('_') || /^[nr]_/.test(name)

// קשרי הקישורים לכל חלק בנפרד (document / footnotes / endnotes) – המזהים (rId) של כל חלק עצמאיים
export async function readLinkRels(read) {
  const out = new Map()
  for (const part of ['document', 'footnotes', 'endnotes']) {
    const rels = await read(`word/_rels/${part}.xml.rels`).catch(() => null),
      m = new Map()
    for (const r of rels?.children || [])
      if (/\/hyperlink$/.test(r.getAttribute('Type') || '')) m.set(r.getAttribute('Id'), r.getAttribute('Target') || '')
    out.set(part, m)
  }
  return out
}

// שדות מורכבים → w:fldSimple. שדה בתוך פסקה – במקומו; תוכן עניינים / מפתח על פני פסקאות – פסקה אחת עם השדה
export function normalizeFields(root) {
  if (!root) return
  const ns = root.namespaceURI || W_NS,
    doc = root.ownerDocument || root
  const runs = Array.from(root.getElementsByTagNameNS(ns, 'r'))
  const stack = [],
    done = []
  for (const r of runs) {
    for (const c of Array.from(r.children)) {
      if (word(c, 'fldChar')) {
        const t = attr(c, 'fldCharType')
        if (t === 'begin') stack.push({ begin: r, instr: '', sep: null, end: null })
        else if (t === 'separate' && stack.length) stack.at(-1).sep = r
        else if (t === 'end' && stack.length) {
          const f = stack.pop()
          f.end = r
          done.push(f)
        }
      } else if (word(c, 'instrText') && stack.length) stack.at(-1).instr += c.textContent
    }
  }
  const paraOf = n => {
    while (n && !word(n, 'p')) n = n.parentNode
    return n
  }
  for (const f of done) {
    const type = fieldType(f.instr)
    if (!INLINE.has(type) && !BLOCK.has(type)) continue
    const p1 = paraOf(f.begin),
      p2 = paraOf(f.end)
    if (!p1 || !p2 || !f.begin.isConnected || !f.end.isConnected) continue
    const fld = doc.createElementNS(ns, 'w:fldSimple')
    fld.setAttributeNS(ns, 'w:instr', f.instr)
    if (INLINE.has(type)) {
      if (f.begin.parentNode !== f.end.parentNode) continue
      // התוצאה (בין separate ל־end) נשמרת בתוך השדה – הטקסט האחרון של ההפניה
      let n = f.begin,
        inResult = false
      f.begin.parentNode.insertBefore(fld, f.begin)
      while (n) {
        const next = n.nextSibling
        if (n === f.sep) inResult = true
        else if (n === f.end) {
          n.remove()
          break
        } else if (inResult && word(n, 'r')) {
          fld.append(n)
          n = next
          continue
        }
        n.remove()
        n = next
      }
    } else {
      if (p1.parentNode !== p2.parentNode) continue
      const np = doc.createElementNS(ns, 'w:p')
      // המוליך שלפני מספר העמוד, והשורות של רשימת המקורות
      const leader = Array.from(child(child(p1, 'pPr'), 'tabs')?.children || []).at(-1)
      if (type === 'TOC' && leader) fld.setAttribute('ktLeader', attr(leader, 'leader') || 'none')
      if (type === BIB) fld.setAttribute('ktRows', JSON.stringify(rowsBetween(p1, p2)))
      const sp = child(child(p2, 'pPr'), 'sectPr')
      if (sp) {
        const pp = doc.createElementNS(ns, 'w:pPr')
        pp.append(sp)
        np.append(pp)
      }
      np.append(fld)
      p1.parentNode.insertBefore(np, p1)
      let n = p1
      while (n) {
        const next = n.nextSibling
        const last = n === p2
        n.remove()
        if (last) break
        n = next
      }
    }
  }
  ownWords(root, ns)
}

/** "עמוד" שלפני ההפניה ו"לעיל" שאחריה נכתבו בסימנייה משלהם: הם חוזרים להיות חלק מההפניה */
function ownWords(root, ns) {
  for (const start of Array.from(root.getElementsByTagNameNS(ns, 'bookmarkStart'))) {
    const name = attr(start, 'name') || '',
      kind = ['word', 'rel'].find(k => name.startsWith(OWN_WORDS[k]))
    if (!kind) continue
    const id = attr(start, 'id'),
      inside = []
    let n = start.nextElementSibling
    while (n && !(word(n, 'bookmarkEnd') && attr(n, 'id') === id)) {
      inside.push(n)
      n = n.nextElementSibling
    }
    const field = kind === 'word' ? n?.nextElementSibling : start.previousElementSibling
    if (!n || !field || !word(field, 'fldSimple')) continue
    field.setAttribute('kt-' + kind, '1')
    for (const x of inside) x.remove()
  }
}

function rowsBetween(first, last) {
  const out = []
  for (let n = first; n; n = n.nextSibling) {
    if (word(n, 'p'))
      out.push(
        Array.from(n.getElementsByTagNameNS(n.namespaceURI, 't'))
          .map(t => t.textContent)
          .join('')
      )
    if (n === last) break
  }
  return out
}

const arg = (instr, sw) => {
  const m = new RegExp('\\\\' + sw + '\\s+"([^"]*)"').exec(instr)
  return m ? m[1] : null
}
const has = (instr, sw) => new RegExp('\\\\' + sw + '(\\s|$)').test(instr)

// Word מפנה לחלק מהכיתוב לפי הטווח של הסימנייה; כאן – לפי הטקסט שהוא הציג. מחזיר אם משהו השתנה
function captionShows(json, doc) {
  const captions = new Map(listCaptions(doc, { styles: {} }).map(c => [c.id, c]))
  let changed = false
  const walk = j => {
    const c = j.type === 'xref' && j.attrs.show === 'text' && captions.get(j.attrs.to),
      shown = c && j.attrs.cache.trim()
    if (c && (shown === c.num || shown === c.body)) {
      j.attrs.show = shown === c.num ? 'num' : 'body'
      changed = true
    }
    j.content?.forEach(walk)
  }
  if (captions.size) walk(json)
  return changed
}

export class RefReader {
  /** @param {Map<string, Map<string, string>>} linkRels @param {any} ktMeta הגדרות רושם שבקובץ, אם יש
   * @param {{ title?: string, author?: string }} [props] המאפיינים שבקובץ */
  constructor(linkRels, ktMeta, props = {}) {
    this.known = { own: !!ktMeta, title: props.title, author: props.author }
    this.rels = linkRels || new Map()
    this.own = ktMeta?.refBlocks || {}
    this.settings = ktMeta?.settings || {}
    this.bmTarget = new Map() // שם סימנייה → מזהה בלוק/ביאור
    this.user = [] // סימניות של המשתמש [{ name, target }]
    this.counts = { links: 0, xrefs: 0, index: 0 }
  }
  // סימניות בתוך פסקה שנקראה → מזהה הבלוק (אם לא נקבע כבר לביאור)
  noteBlock(p, id) {
    if (!id) return
    for (const b of Array.from(p.getElementsByTagNameNS(p.namespaceURI, 'bookmarkStart')))
      this.claim(attr(b, 'name'), id)
  }
  claim(name, id) {
    if (!name || this.bmTarget.has(name)) return
    this.bmTarget.set(name, id)
    if (!isInternal(name)) this.user.push({ name: name.replace(/_/g, ' '), target: id })
  }
  /** הבלוק הצטרף לבלוק אחר (כיתוב לתמונה), והסימניות עוברות איתו */
  moveTarget(from, to) {
    for (const [name, id] of this.bmTarget) if (id === from) this.bmTarget.set(name, to)
    for (const b of this.user) if (b.target === from) b.target = to
  }
  // סימניות שצמודות לציון ביאור (לפני הריצה של הציון) → מזהה הביאור
  noteRefBookmarks(run, noteId) {
    let n = run.previousElementSibling
    while (n && word(n, 'bookmarkStart')) {
      this.claim(attr(n, 'name'), noteId)
      n = n.previousElementSibling
    }
  }
  linkMark(h) {
    const anchor = attr(h, 'anchor'),
      rid = h.getAttributeNS(R_NS, 'id')
    if (anchor) {
      this.counts.links++
      return schema.marks.link.create({ to: '__bm:' + anchor })
    }
    const part = h.ownerDocument?.documentElement?.localName || 'document'
    const href = rid && this.rels.get(part)?.get(rid)
    if (href && /^(https?:|mailto:)/i.test(href)) {
      this.counts.links++
      return schema.marks.link.create({ href })
    }
    return null
  }
  // w:fldSimple בתוך פסקה: הפניה או ערך במפתח (אחר – null, והתוכן נקרא כרגיל)
  inlineField(f) {
    const instr = attr(f, 'instr') || '',
      type = fieldType(instr)
    if (type === 'XE') {
      const m = /XE\s+"([^"]*)"/i.exec(instr)
      if (!m) return null
      const [term, ...sub] = m[1].split(':'),
        see = arg(instr, 't')
      this.counts.index++
      return schema.nodes.index_entry.create({
        term: term.trim(),
        sub: sub.join(':').trim() || null,
        see: see ? see.replace(/^ראה\s+/, '') : null,
        bold: has(instr, 'b'),
        italic: has(instr, 'i')
      })
    }
    if (type === 'SEQ') return readSeq(instr, f.textContent)
    if (type === CITE) {
      const { src, page } = ownData(instr)
      return src ? schema.nodes.cite.create({ src, page: page || '', cache: f.textContent }) : null
    }
    if (type === 'PAGE' || type === 'NUMPAGES') return fieldNode(type === 'PAGE' ? 'page' : 'pages')
    if (DOC_FIELD_TYPES.includes(type)) {
      const to = fieldFromInstr(instr, f.textContent, this.known)
      return to ? schema.nodes.xref.create({ to, show: 'text', cache: f.textContent }) : null
    }
    if (!/^(REF|NOTEREF|PAGEREF)$/.test(type)) return null
    const bm = (instr.trim().split(/\s+/)[1] || '').replace(/"/g, '')
    if (!bm) return null
    this.counts.xrefs++
    const part = /^_Ref([nb])_/.exec(bm)?.[1], // הפניה לכיתוב (docxrefs.js partBookmark)
      numbered = type === 'NOTEREF' || part === 'n' || has(instr, 'r') || has(instr, 'n') || has(instr, 'w'),
      place = has(instr, 'p'),
      show = type === 'PAGEREF' ? 'page' : numbered ? 'num' : place ? 'dir' : part ? 'body' : 'text'
    return schema.nodes.xref.create({
      to: '__bm:' + bm,
      show,
      cache: show === 'page' ? '' : f.textContent,
      rel: (place && show !== 'dir') || f.hasAttribute('kt-rel'),
      word: f.hasAttribute('kt-word'),
      link: has(instr, 'h')
    })
  }
  // פסקה שכולה שדה TOC / INDEX → בלוק. prev = הפסקה הקודמת (כותרת בסגנון TOC Heading / index heading)
  blockField(p, prevTitle) {
    const kids = Array.from(p.children).filter(c => !word(c, 'pPr'))
    if (kids.length !== 1 || !word(kids[0], 'fldSimple')) return null
    const instr = attr(kids[0], 'instr') || '',
      type = fieldType(instr)
    if (!BLOCK.has(type)) return null
    const own = this.own[prevTitle?.own] || {}
    if (type === BIB) {
      const [title = '', ...cache] = JSON.parse(kids[0].getAttribute('ktRows') || '[]'),
        { all, style } = ownData(instr)
      if (style && style !== citeStyle({ settings: this.settings })) this.settings.citeStyle = style
      return schema.nodes.bib_block.create({ id: newId(), title, all: all === true, cache })
    }
    if (type === 'TOC') {
      const o = arg(instr, 'o'),
        depth = o ? Math.min(4, Math.max(1, +(o.split('-')[1] || 2))) : 2
      const c = arg(instr, 'c'),
        leader = { hyphen: 'dash', underscore: 'line', middleDot: 'dot' }[kids[0].getAttribute('ktLeader') || '']
      return schema.nodes.toc.create({
        ...own,
        ...(leader && !own.leader ? { leader: leader === 'dot' ? null : leader } : {}),
        ...(c ? { of: c.replace(/_/g, ' ') } : {}),
        id: newId(),
        depth,
        title: prevTitle?.text ?? 'תוכן העניינים',
        pages: !has(instr, 'n'),
        dots: arg(instr, 'p') == null && kids[0].getAttribute('ktLeader') !== 'none'
      })
    }
    return schema.nodes.index_block.create({
      ...own,
      letters: arg(instr, 'h') != null,
      runin: has(instr, 'r'),
      id: newId(),
      cols: Math.min(3, Math.max(1, +(arg(instr, 'c') || 2))),
      title: prevTitle?.text ?? 'מפתח עניינים',
      by: prevTitle?.seif ? 'seif' : 'page'
    })
  }
  // פסקת כותרת של תוכן עניינים / מפתח (מדולגת; הכותרת עוברת לבלוק)
  titleOf(p, styleName) {
    if (!/^(TOC ?Heading|index heading)$/i.test(styleName || '')) return null
    const marks = Array.from(p.getElementsByTagNameNS(p.namespaceURI, 'bookmarkStart')).map(b => attr(b, 'name') || '')
    return {
      text: p.textContent.trim(),
      seif: marks.some(m => m.startsWith('_ktixseif')),
      own: marks.find(m => m.startsWith(BLOCK_MARK))?.slice(BLOCK_MARK.length)
    }
  }
  // אחרי בניית המסמך: הפניות וקישורים פנימיים לפי הסימניות → מזהי היעדים
  resolve(doc) {
    const fix = to => {
      if (!to || !to.startsWith('__bm:')) return to
      return this.bmTarget.get(to.slice(5)) || null
    }
    const walk = j => {
      if (j.type === 'xref') j.attrs = { ...j.attrs, to: fix(j.attrs.to) }
      if (j.marks)
        j.marks = j.marks
          .map(m => (m.type === 'link' && m.attrs?.to ? { ...m, attrs: { ...m.attrs, to: fix(m.attrs.to) } } : m))
          .filter(m => !(m.type === 'link' && !m.attrs.to && !m.attrs.href))
      if (j.content) j.content.forEach(walk)
    }
    const j = doc.toJSON()
    walk(j)
    const out = schema.nodeFromJSON(j)
    return captionShows(j, out) ? schema.nodeFromJSON(j) : out
  }
  bookmarks() {
    return this.user.map(b => ({ id: newId('bm'), target: b.target, name: b.name }))
  }
}
