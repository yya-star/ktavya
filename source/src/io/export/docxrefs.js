// @ts-check
// מבני Word אמיתיים לקישורים ולהפניות (ייצוא DOCX):
//   קישור לאתר  → w:hyperlink r:id (קשר חיצוני ב־document.xml.rels)      קישור פנימי → w:hyperlink w:anchor
//   יעד (כותרת/סעיף/ביאור) → סימנייה נסתרת _Ref…, סימנייה של המשתמש → סימנייה בשמה
//   הפניה צולבת → שדה REF / REF \r / NOTEREF / PAGEREF עם התוצאה האחרונה
//   ערך במפתח → שדה XE,  מפתח עניינים → שדה INDEX,  תוכן עניינים → שדה TOC (\o \h, \n בלי עמודים, \p בלי נקודות)
// הקריאה חזרה – io/docx/refs.js. נקרא מ־io/export/docx.js בלבד.
import { listTargets, targetText, refBookmark, userBookmark } from '../../doc/targets.js'
import { tocLevel } from '../../doc/outlinelevel.js'
import { collectIndex } from '../../doc/indexdata.js'

import { X } from './xmlesc.js' // עותק אחד שמסנן גם תווי בקרה
const q = s => String(s).replace(/"/g, "'") // מרכאות בתוך הוראת שדה

export function wordRefs(doc, meta) {
  const targets = listTargets(doc, meta),
    byId = new Map()
  for (const t of targets) if (!byId.has(t.id)) byId.set(t.id, t)
  const wanted = new Set()
  let fields = false
  doc.descendants(n => {
    if (n.type.name === 'xref' && n.attrs.to) wanted.add(n.attrs.to)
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
  let bid = 700000
  const bookmarkId = () => bid++
  const rels = []
  const names = id => [...(wanted.has(id) ? [refBookmark(id)] : []), ...(userNames.get(id) || [])]

  // סימניות סביב תוכן של בלוק או סביב ציון ביאור: [פתיחה, סגירה]
  function around(id) {
    const ns = id ? names(id) : []
    if (!ns.length) return ['', '']
    const ids = ns.map(bookmarkId)
    return [
      ns.map((n, i) => `<w:bookmarkStart w:id="${ids[i]}" w:name="${X(n)}"/>`).join(''),
      ids.map(i => `<w:bookmarkEnd w:id="${i}"/>`).join('')
    ]
  }
  // עוטף פסקה מוכנה (<w:p>…</w:p>) בסימניות של הבלוק
  function wrapPara(xml, id) {
    const [s, e] = around(id)
    if (!s) return xml
    const k = xml.indexOf('</w:pPr>'),
      at = k >= 0 ? k + 8 : xml.indexOf('>') + 1
    return xml.slice(0, at) + s + xml.slice(at, -6) + e + '</w:p>'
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
  const simple = (instr, runs) => `<w:fldSimple w:instr="${X(instr)}">${runs}</w:fldSimple>`
  const fc = t => `<w:r><w:fldChar w:fldCharType="${t}"/></w:r>`
  const instrRun = instr => `<w:r><w:instrText xml:space="preserve">${X(instr)}</w:instrText></w:r>`

  // run(text) – פונקציה מ־docx.js שמחזירה ריצת טקסט בעיצוב הנוכחי
  function xref(node, run) {
    const a = node.attrs,
      t = byId.get(a.to),
      bm = refBookmark(a.to)
    const result = a.show === 'page' ? '?' : a.cache || targetText(t, a.show)
    // לטקסט של ביאור אין שדה ב־Word (NOTEREF מציג תמיד מספר) – נכתב הטקסט עצמו
    if (t?.kind === 'note' && a.show !== 'num' && a.show !== 'page') return run(result)
    const instr =
      a.show === 'page'
        ? ` PAGEREF ${bm} \\h `
        : t?.kind === 'note'
          ? ` NOTEREF ${bm} \\h `
          : a.show === 'num'
            ? ` REF ${bm} \\r \\h `
            : ` REF ${bm} \\h `
    return simple(instr, run(result))
  }
  function xe(node) {
    const a = node.attrs
    const entry = a.sub ? a.term + ':' + a.sub : a.term
    return fc('begin') + instrRun(` XE "${q(entry)}"${a.see ? ` \\t "ראה ${q(a.see)}"` : ''} `) + fc('end')
  }
  // שדה על פני כמה פסקאות: paras = מערך פנימי של פסקאות (בלי <w:p>), ההתחלה בראשונה והסוף באחרונה
  function blockField(instr, paras, pPr) {
    if (!paras.length) paras = ['']
    return paras
      .map(
        (inner, i) =>
          `<w:p>${pPr}${i === 0 ? fc('begin') + instrRun(instr) + fc('separate') : ''}${inner}${i === paras.length - 1 ? fc('end') : ''}</w:p>`
      )
      .join('')
  }
  // run(text, extra) מ־docx.js
  function toc(node, run) {
    const a = node.attrs,
      depth = a.depth || 2
    const instr = ` TOC \\o "1-${depth}" \\h \\z${a.pages === false ? ' \\n' : ''}${a.dots === false ? ' \\p " "' : ''} `
    const rows = []
    doc.forEach(n => {
      const lv = tocLevel(n)
      if (lv && lv <= depth) rows.push(n)
    }) // גם רמת חלוקה
    const title = `<w:p><w:pPr><w:pStyle w:val="TOCHeading"/><w:bidi/><w:jc w:val="center"/></w:pPr>${a.title ? run(a.title, { bold: true }) : ''}</w:p>`
    const paras = rows.map(
      n => `<w:hyperlink w:anchor="${X(refBookmark(n.attrs.id))}" w:history="1">${run(n.textContent)}</w:hyperlink>`
    )
    rows.forEach(n => wanted.add(n.attrs.id)) // היעדים של תוכן העניינים (נרשמים לפני כתיבת הכותרות)
    return title + blockField(instr, paras, '<w:pPr><w:bidi/></w:pPr>')
  }
  function index(node, run) {
    const a = node.attrs,
      data = collectIndex(doc, meta)
    const instr = ` INDEX \\c "${a.cols || 2}" \\z "1037" `
    const seifMark =
      a.by === 'seif' ? `<w:bookmarkStart w:id="${bid}" w:name="_ktixseif${bid}"/><w:bookmarkEnd w:id="${bid++}"/>` : ''
    const title = `<w:p><w:pPr><w:pStyle w:val="IndexHeading"/><w:bidi/><w:jc w:val="center"/></w:pPr>${seifMark}${a.title ? run(a.title, { bold: true }) : ''}</w:p>`
    const nums = refs => (a.by === 'seif' ? [...new Set(refs.map(r => r.seif).filter(Boolean))].join(', ') : '')
    const paras = []
    for (const t of data) {
      paras.push(run(t.term) + run(t.see ? ', ראה ' + t.see : nums(t.refs) ? ', ' + nums(t.refs) : ''))
      for (const s of t.subs)
        paras.push(run('   ' + s.sub) + run(s.see ? ', ראה ' + s.see : nums(s.refs) ? ', ' + nums(s.refs) : ''))
    }
    return title + blockField(instr, paras, '<w:pPr><w:bidi/></w:pPr>')
  }
  // יעדים שנקבעו רק תוך כדי (תוכן עניינים) – צריך לדעת מראש, לפני שהכותרות נכתבות
  doc.forEach(n => {
    if (n.type.name === 'toc')
      doc.forEach(h => {
        const lv = tocLevel(h)
        if (lv && lv <= (n.attrs.depth || 2)) wanted.add(h.attrs.id)
      })
  })

  return {
    bookmarkId,
    around,
    wrapPara,
    hyperlink,
    xref,
    xe,
    toc,
    index,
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
