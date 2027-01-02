// @ts-check
// מבני Word אמיתיים לקישורים ולהפניות (ייצוא DOCX):
//   קישור לאתר  → w:hyperlink r:id (קשר חיצוני ב־document.xml.rels)      קישור פנימי → w:hyperlink w:anchor
//   יעד (כותרת/סעיף/ביאור) → סימנייה נסתרת _Ref…, סימנייה של המשתמש → סימנייה בשמה
//   הפניה צולבת → שדה REF / REF \r / NOTEREF / PAGEREF עם התוצאה האחרונה; "לעיל/להלן" → \p
//   כיתוב → סימניות לכולו, לתווית עם המספר ולטקסט, כדי שהפניה תראה כל אחד מהם
// תוכן עניינים, מפתח ורשימות – docxtoc.js; בניית השדות – docxfields.js. הקריאה חזרה – io/docx/refs.js.
import { listTargets, targetText, refBookmark, userBookmark } from '../../doc/targets.js'
import { computeNumbering } from '../../editor/plugins.js'
import { entriesFor } from '../../doc/tocentries.js'
import { isDocField, isPageField, isField } from '../../doc/pagefield.js'
import { docFieldText, fieldInstr } from '../../doc/docfields.js'
import { simpleField } from './docxfields.js'
import { wordBlocks } from './docxtoc.js'
import { X } from './xmlesc.js' // עותק אחד שמסנן גם תווי בקרה

// הסוג של ההפניה לכיתוב נרשם בשם הסימנייה: כולו, התווית והמספר, או הטקסט
const PART = { num: 'n', body: 'b' }
/** סימניות סביב "עמוד" ו"לעיל" של הפניה */
export const OWN_WORDS = { word: '_ktword', rel: '_ktrel' }
const partBookmark = (id, show) => refBookmark(id).replace('_Ref', '_Ref' + (PART[show] ? PART[show] + '_' : ''))

/** @param {import('prosemirror-model').Node} doc @param {any} meta
 * @param {{ firstId?: number, native?: boolean, named?: Set<string> }} [opts] firstId – המספר הראשון לסימנייה; native – קובץ Word פתוח;
 * named – סימניות ששורות של תוכן העניינים כבר מפנות אליהן */
export function wordRefs(doc, meta, { firstId = 700000, native = false, named = new Set() } = {}) {
  const targets = listTargets(doc, meta),
    byId = new Map()
  for (const t of targets) if (!byId.has(t.id) || t.kind === 'caption') byId.set(t.id, t)
  const wanted = new Set()
  // תמונה עטופה: הכיתוב שלה אינו פסקה ב־Word, ואין למה להפנות
  const floating = new Set()
  let fields = false
  doc.descendants(n => {
    if (named.size && n.isTextblock && named.has(refBookmark(n.attrs.id))) wanted.add(n.attrs.id)
    if (n.type.name === 'image' && n.attrs.wrap === 'around') floating.add(n.attrs.id)
    if (n.type.name === 'xref' && n.attrs.to && !isField(n.attrs.to) && !isDocField(n.attrs.to)) wanted.add(n.attrs.to)
    if (['xref', 'index_entry', 'index_block', 'toc'].includes(n.type.name)) fields = true
    for (const m of n.marks) if (m.type.name === 'link' && m.attrs.to) wanted.add(m.attrs.to)
    return true
  })
  const userNames = new Map(),
    used = new Set()
  for (const b of Array.isArray(meta.settings?.bookmarks) ? meta.settings.bookmarks : []) {
    let nm = userBookmark(b.name),
      k = 2
    while (used.has(nm)) nm = userBookmark(b.name) + '_' + k++
    used.add(nm)
    userNames.set(b.target, [...(userNames.get(b.target) || []), nm])
  }
  let bid = firstId
  const bookmarkId = () => bid++
  const rels = []
  const names = id => [...(wanted.has(id) ? [refBookmark(id)] : []), ...(userNames.get(id) || [])]

  /** סימניות סביב תוכן: [פתיחה, סגירה] @param {string[]} names */
  function marked(names) {
    const ids = names.map(bookmarkId)
    return [
      names.map((n, i) => `<w:bookmarkStart w:id="${ids[i]}" w:name="${X(n)}"/>`).join(''),
      ids.map(i => `<w:bookmarkEnd w:id="${i}"/>`).join('')
    ]
  }
  const around = id => marked(id ? names(id) : [])
  // עוטף פסקה מוכנה (<w:p>…</w:p>) בסימניות של הבלוק. head – האורך של תחילת הפסקה, עד אחרי המאפיינים שלה
  function wrapPara(xml, id, head = 0) {
    const [s, e] = around(id)
    if (!s) return xml
    const k = xml.indexOf('</w:pPr>'),
      at = head || (k >= 0 ? k + 8 : xml.indexOf('>') + 1)
    return xml.slice(0, at) + s + xml.slice(at, -6) + e + '</w:p>'
  }
  /** סימניות בתוך כיתוב, למי שמפנה אליו @param {string} id @returns {import('./docxfields.js').CaptionMarks} */
  function captionMarks(id) {
    const wrap = names => xml => {
      const [s, e] = marked(names)
      return s + xml + e
    }
    const part = show => wrap(wanted.has(id) ? [partBookmark(id, show)] : [])
    return { whole: wrap(names(id)), head: part('num'), body: part('body') }
  }
  /** אותן סימניות בפסקת כיתוב, תוך כדי הכתיבה שלה: number – אחרי המספר, end – בסוף @param {string} id */
  function captionParts(id) {
    const marks = captionMarks(id)
    let cut = 0
    return {
      number(xml) {
        if (cut) return xml
        const out = marks.head(xml)
        cut = out.length
        return out
      },
      end: xml => (cut && cut < xml.length ? xml.slice(0, cut) + marks.body(xml.slice(cut)) : xml)
    }
  }
  // לכל חלק (גוף / הערות שוליים / הערות סיום) קובץ קשרים משלו – קישור בתוך הערת שוליים נרשם ב־footnotes.xml.rels
  let part = 'document'
  function hyperlink(mark, runs) {
    if (mark.attrs.to)
      return `<w:hyperlink w:anchor="${X(refBookmark(mark.attrs.to))}" w:history="1">${runs.replace(/<w:rPr>/g, '<w:rPr><w:rStyle w:val="Hyperlink"/>')}</w:hyperlink>`
    if (!mark.attrs.href) return runs
    const rid = 'rIdLink' + (rels.length + 1)
    rels.push({ rid, href: mark.attrs.href, part })
    return `<w:hyperlink r:id="${rid}" w:history="1">${runs.replace(/<w:rPr>/g, '<w:rPr><w:rStyle w:val="Hyperlink"/>')}</w:hyperlink>`
  }
  /** מספר של כותרת או סעיף שכתוב בקובץ כטקסט (ב־Word המתג r קורא רק מספור של Word) @param {any} t */
  const written = t => !native && !!t.num && (t.kind === 'heading' || t.kind === 'seif')
  /** @param {string} id @param {string} xml המספר, כמו שהוא נכתב לפני הטקסט */
  const numberMark = (id, xml) =>
    xml && wanted.has(id) && written(byId.get(id) || {}) ? captionMarks(id).head(xml) : xml
  // run(text) – פונקציה של הכותב שמחזירה ריצת טקסט בעיצוב הנוכחי
  function xref(node, run) {
    const { to, show, cache, rel, word, link } = node.attrs,
      t = byId.get(to),
      go = link ? '\\h ' : '',
      // המילה כבר חושבה לפי המקום (doc/targets.js)
      place = () => simpleField(` REF ${refBookmark(to)} \\p ${go}`, run(/לעיל$/.test(cache) ? 'לעיל' : 'להלן'))
    if (isField(to)) return simpleField(` ${isPageField(to) ? 'PAGE' : 'NUMPAGES'} \\* MERGEFORMAT `, run('1'), native)
    if (isDocField(to)) return simpleField(fieldInstr(to), run(docFieldText(to, meta)))
    if (!t) return run(cache || '')
    if (floating.has(to)) return run([show === 'page' ? (word ? 'עמוד ?' : '?') : '', cache].filter(Boolean).join(' '))
    if (show === 'dir') return place()
    // מילה שהיא חלק מההפניה ברושם, ולא טקסט שהמשתמש כתב לידה (io/docx/refs.js ownWords)
    const own = (name, xml) => {
      const [s, e] = marked([name + bookmarkId()])
      return s + xml + e
    }
    const after = rel ? own(OWN_WORDS.rel, run(' ') + place()) : ''
    if (show === 'page') {
      // בקובץ Word פתוח Word מחשב את המספר כשהוא פותח; בייצוא – כל השדות מתעדכנים (settings.xml)
      return (
        (word ? own(OWN_WORDS.word, run('עמוד ')) : '') +
        simpleField(` PAGEREF ${refBookmark(to)} ${go}`, run('?'), native) +
        after
      )
    }
    const text = targetText(t, show)
    // לטקסט של ביאור אין שדה ב־Word (NOTEREF מציג תמיד מספר) – נכתב הטקסט עצמו
    if (t.kind === 'note' && show !== 'num') return run(text) + (rel ? run(' ') + place() : '')
    const instr =
      t.kind === 'note'
        ? ` NOTEREF ${refBookmark(to)} ${go}`
        : t.kind === 'caption'
          ? ` REF ${partBookmark(to, show)} ${go}`
          : show === 'num' && written(t)
            ? ` REF ${partBookmark(to, 'num')} ${go}`
            : ` REF ${refBookmark(to)} ${show === 'num' ? '\\r ' : ''}${go}`
    return simpleField(instr, run(text)) + after
  }

  const blocks = wordBlocks(doc, meta, computeNumbering(doc, meta), {
    bookmarkId,
    anchor: id => (native || floating.has(id) ? null : refBookmark(id))
  })
  // היעדים של תוכן העניינים ידועים לפני שהכותרות נכתבות
  if (!native)
    doc.forEach(n => {
      if (n.type.name === 'toc') for (const e of entriesFor(n.attrs, blocks.entries)) wanted.add(e.id)
    })

  return {
    bookmarkId,
    around,
    wrapPara,
    hyperlink,
    captionMarks,
    captionParts,
    numberMark,
    xref,
    blocks,
    get fields() {
      return fields
    },
    setPart(p) {
      part = p
    },
    relsXml: (p = 'document') =>
      rels
        .filter(r => r.part === p)
        .map(
          r =>
            `<Relationship Id="${r.rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="${X(r.href)}" TargetMode="External"/>`
        )
        .join('')
  }
}
