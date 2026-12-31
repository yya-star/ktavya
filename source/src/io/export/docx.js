// @ts-check
import { writeTable } from './docxtable.js'
// ייצוא DOCX (exportDOCX ומאפייני ריצה): גוף המסמך – ריצות, פסקאות, בלוקים, מקטעים, הערות שוליים/סיום.
import { dividerText, NEW_LOOKS } from '../../doc/dividers.js'
import { leadOf, leadRange, leadLook, styleOf } from '../../editor/plugins.js'
import { markPlacement } from '../../doc/docstyles.js'
import { notesBySystem } from './text.js'
import { bodyCols, colsActive } from '../../doc/sections.js'
import { wordRefs } from './docxrefs.js'
import { wordComments } from './docxcomments.js'
import { frameXml } from './docxframe.js'
import { X } from './xmlesc.js'
import { noteColsOf } from '../../doc/model.js'
import { fxRunProps, RPR_KEYS } from '../../doc/runfx.js'
import { widowXml, lineMinAttr, afterIndXml, outlineXml } from './docxpara.js'
import { wordNumbering } from './docxnumbering.js'
import { wordImages } from './docximages.js'
import { wordHeadersFooters } from './docxhf.js'
import { wordStyles } from './docxstyles.js'
import { packDocx, KTAVYA_NS } from './docxpackage.js'
import { hfEdges } from '../../doc/hfedges.js'
import { hintAttrs, indent2Hanging, HINT_MARK } from '../../doc/wordhints.js'
import { customMarkSystems, markedReference, markInNote } from './docxmarks.js'

// רוחב טקסט בנקודות (לקירוב של הזחת שורה שנייה). בלי DOM – הערכה לפי מספר האותיות
let measureCtx = null
function measurePt(text, font, size) {
  const pt = size || 12
  if (typeof document === 'undefined') return text.length * pt * 0.5
  measureCtx ||= document.createElement('canvas').getContext('2d')
  measureCtx.font = `${pt}pt "${font || 'Frank Ruhl Libre'}", serif`
  return measureCtx.measureText(text).width * 0.75
}

export { KTAVYA_NS }

// ---------- DOCX ----------

export function exportDOCX(doc, meta, opts = {}) {
  const mode = opts.modes || {} // sysId -> end | footnote | inline | omit
  const { num, byId, groups } = notesBySystem(doc, meta)
  const modeOf = sid => {
    if (mode[sid]) return mode[sid]
    const r = (meta.systems.find(s => s.id === sid) || {}).role
    return r === 'foot' ? 'footnote' : r === 'end' ? 'endnote' : r === 'side' ? 'inline' : 'end'
  }
  const marked = customMarkSystems(groups, modeOf) // כמה סדרות באותו מקום – סימן מותאם לכל הערה
  let bm = 1
  const refs = wordRefs(doc, meta) // קישורים, סימניות, הפניות, מפתח ותוכן עניינים
  const comments = wordComments(doc, meta) // הערות מגיה
  let inNotes = false // בזמן כתיבת הערות השוליים והסיום
  const footnotes = [],
    endnotes = []
  // גשר ל־Word – לכל מערכת סגנון משלה בהערות השוליים/הסיום ("כתביא – <שם המערכת>"), כדי שבייבוא חזרה כל הערה תחזור למערכת שלה
  const sysKey = sid => String(sid).replace(/[^A-Za-z0-9]/g, '') || 'x'
  const noteStyle = sid => (meta.systems.some(s => s.id === sid) ? 'KtavyaNote_' + sysKey(sid) : null)
  const refStyle = sid =>
    meta.systems.some(s => s.id === sid)
      ? 'KtavyaRef_' + sysKey(sid)
      : modeOf(sid) === 'endnote'
        ? 'EndnoteReference'
        : 'FootnoteReference'
  const P = meta.styles.para
  let liIdx = 0

  const FMAP = opts.mapFonts
    ? {
        'Frank Ruhl Libre': 'FrankRuehl',
        'David Libre': 'David',
        'Noto Serif Hebrew': 'Times New Roman',
        'Noto Rashi Hebrew': 'Guttman Rashi'
      }
    : {}
  const mf = f => (f && FMAP[f]) || f
  // כל מאפיין פעם אחת ובסדר של סכמת Word (ECMA-376 CT_RPr), בלי כפילויות (b מסימון וגם מהכותרת)
  const RPR_ORDER = RPR_KEYS // גם caps, dstrike, vanish (doc/runfx.js)
  function rPr(marks, extra = {}) {
    const r = { rtl: '<w:rtl/>' }
    let font = extra.font,
      size = extra.size
    for (const m of marks) {
      const t = m.type.name
      if (t === 'bold' || t === 'dibur') r.b = '<w:b/><w:bCs/>'
      if (t === 'italic') r.i = '<w:i/><w:iCs/>'
      if (t === 'sup') r.vertAlign = '<w:vertAlign w:val="superscript"/>'
      if (t === 'sub') r.vertAlign = '<w:vertAlign w:val="subscript"/>'
      if (t === 'color') r.color = `<w:color w:val="${m.attrs.color.replace('#', '')}"/>`
      if (t === 'highlight') r.highlight = '<w:highlight w:val="yellow"/>'
      if (t === 'font') font = m.attrs.family
      if (t === 'size') size = m.attrs.pt
      if (t === 'scale') size = ((size || meta.styles.para.body?.size || 12) * m.attrs.pct) / 100
      if (t === 'spaced') r.spacing = '<w:spacing w:val="40"/>'
      if (t === 'rashi' || t === 'inline_note') {
        font = meta.styles.chars.rashi.font || font
        size = (size || 12) * 0.85
      }
      if (t === 'source') size = (size || 12) * 0.85
    }
    fxRunProps(marks, r) // קו תחתון/חוצה, מוסתר, הגבהה, ריווח, אותיות
    if (extra.bold) r.b = '<w:b/><w:bCs/>'
    if (extra.sup) r.vertAlign = '<w:vertAlign w:val="superscript"/>'
    if (extra.sub) r.vertAlign = '<w:vertAlign w:val="subscript"/>'
    if (extra.raisePt) r.position = `<w:position w:val="${Math.round(extra.raisePt * 2)}"/>`
    if (font) {
      font = mf(font)
      r.rFonts = `<w:rFonts w:ascii="${X(font)}" w:hAnsi="${X(font)}" w:cs="${X(font)}"/>`
    }
    if (size) r.sz = `<w:sz w:val="${Math.round(size * 2)}"/><w:szCs w:val="${Math.round(size * 2)}"/>`
    if (extra.color) r.color = `<w:color w:val="${extra.color}"/>`
    return '<w:rPr>' + RPR_ORDER.map(k => r[k] || '').join('') + '</w:rPr>'
  }
  function textRun(t, marks, extra) {
    return t
      .split('\t')
      .map(
        (part, i) =>
          (i ? `<w:r>${rPr(marks, extra)}<w:tab/></w:r>` : '') +
          (part ? `<w:r>${rPr(marks, extra)}<w:t xml:space="preserve">${X(part)}</w:t></w:r>` : '')
      )
      .join('')
  }
  function inline(node, extra = {}, leadTo = 0, leadEx = null) {
    let out = ''
    let pos = 0
    node.forEach(c => {
      const isLead = pos < leadTo
      const ex = isLead ? leadEx || { ...extra, bold: true } : extra
      if (c.isText) out += comments.before(node, pos)
      if (c.isText && isLead && pos + c.text.length > leadTo) {
        const k = leadTo - pos
        out += textRun(c.text.slice(0, k), c.marks, ex) + textRun(c.text.slice(k), c.marks, extra)
      } else if (c.isText) {
        const link = c.marks.find(m => m.type.name === 'link'),
          runs = textRun(c.text, c.marks, ex)
        out += link ? refs.hyperlink(link, runs) : runs
      } else if (c.type.name === 'hard_break') out += '<w:r><w:br/></w:r>'
      else if (c.type.name === 'xref') out += refs.xref(c, t => textRun(t, c.marks, ex))
      else if (c.type.name === 'index_entry') out += refs.xe(c)
      else if (c.type.name === 'note') out += noteRef(c)
      if (c.isText) out += comments.after(node, pos)
      pos += c.nodeSize
    })
    return out
  }
  function noteRef(n) {
    const [s, e] = refs.around(n.attrs.id)
    const x = noteRef0(n)
    return x ? s + x + e : x
  }
  function noteRef0(n) {
    const id = n.attrs.id
    const m = modeOf(n.attrs.sys)
    const l = num.labels.get(id)
    if (m === 'omit') return ''
    // ב־Word אין הערה בתוך הערה: ביאור מקונן נכתב בסוגריים בתוך הביאור שמעליו, כדי שהטקסט לא יאבד
    if (m === 'inline' || (inNotes && (m === 'footnote' || m === 'endnote')))
      return textRun(' (', [], {}) + inline(n, { size: 10 }) + textRun(')', [], {})
    if (m === 'footnote') {
      const fid = footnotes.length + 1
      const mark = marked.has(n.attrs.sys) && l ? { ref: l.mark, note: l.label } : null
      footnotes.push({ fid, n, mark })
      if (mark) return markedReference('footnote', fid, refStyle(n.attrs.sys), mark.ref)
      return `<w:r><w:rPr><w:rStyle w:val="${refStyle(n.attrs.sys)}"/><w:rtl/></w:rPr><w:footnoteReference w:id="${fid}"/></w:r>`
    }
    if (m === 'endnote') {
      const eid = endnotes.length + 1
      const mark = marked.has(n.attrs.sys) && l ? { ref: l.mark, note: l.label } : null
      endnotes.push({ eid, n, mark })
      if (mark) return markedReference('endnote', eid, refStyle(n.attrs.sys), mark.ref)
      return `<w:r><w:rPr><w:rStyle w:val="${refStyle(n.attrs.sys)}"/><w:rtl/></w:rPr><w:endnoteReference w:id="${eid}"/></w:r>`
    }
    const b = bm++
    const lab = l ? l.mark || '*' : '*'
    return `<w:bookmarkStart w:id="${b}" w:name="r_${X(id)}"/><w:hyperlink w:anchor="n_${X(id)}"><w:r>${rPr([], markRunProps(meta.systems.find(s => s.id === n.attrs.sys) || {}))}<w:t xml:space="preserve">${X(lab)}</w:t></w:r></w:hyperlink><w:bookmarkEnd w:id="${b}"/>`
  }
  function pPr(node, opts2 = {}) {
    const a = node.attrs || {}
    const st = node.type.name === 'paragraph' ? P[a.style || meta.settings.defaultStyle] || P.body : null
    const align =
      a.align ||
      (st && st.align) ||
      (node.type.name === 'heading' ? (meta.styles.heading[a.level] || {}).align : 'both')
    const jc = { justify: 'both', right: 'right', left: 'left', center: 'center', both: 'both' }[align] || 'both'
    const r = []
    if (opts2.style) r.push(`<w:pStyle w:val="${opts2.style}"/>`)
    if (a.keepNext || node.type.name === 'heading') r.push('<w:keepNext/>')
    if (a.keepTogether) r.push('<w:keepLines/>')
    if (a.breakBefore) r.push('<w:pageBreakBefore/>')
    r.push(widowXml(a))
    if (opts2.num) r.push(`<w:numPr><w:ilvl w:val="${opts2.num.ilvl}"/><w:numId w:val="${opts2.num.numId}"/></w:numPr>`)
    r.push(frameXml(a, st)) // גבול, הצללה, תחנות טאב (io/export/docxframe.js)
    r.push(a.dir === 'ltr' ? '<w:bidi w:val="0"/>' : '<w:bidi/>')
    const sa = a.spaceAfter != null ? a.spaceAfter : st ? st.spaceAfter : 6
    const lh = a.lineHeight || (st && st.lh) || 1.3
    const sb = a.spaceBefore != null ? a.spaceBefore : (st && st.spaceBefore) || 0
    // ריווח מדויק (lineExact) ← w:lineRule="exact"; הזחה תלויה ← w:hanging
    const line = a.lineExact
      ? `w:line="${Math.round(a.lineExact * 20)}" w:lineRule="exact"`
      : a.lineMin
        ? lineMinAttr(a)
        : `w:line="${Math.round(lh * 200)}" w:lineRule="auto"`
    r.push(`<w:spacing w:before="${Math.round(sb * 20)}" w:after="${Math.round(sa * 20)}" ${line}/>`)
    const ind = (a.indent ?? st?.indent ?? 0) + (opts2.indent || 0)
    const twPerEm = 20 * (a.size || st?.size || meta.styles.heading?.[a.level]?.size || 12)
    const fi = a.firstIndent != null ? a.firstIndent : (st && st.firstIndent) || 0
    const indEnd = a.indentEnd != null ? a.indentEnd : (st && st.indentEnd) || 0 // הזחה מהסוף
    // הזחת שורה שנייה (שאין לה מקבילה ב־Word) נכתבת בקירוב: הזחה תלויה ברוחב המילה הראשונה
    const hang = opts2.hang && !opts2.num && !fi ? opts2.hang : 0
    if ((!opts2.num && (ind || fi || indEnd || hang)) || a.indent != null || a.indentEnd != null)
      r.push(
        `<w:ind${!opts2.num || a.indent != null ? ` w:start="${Math.round(ind * (hang ? 240 : twPerEm)) + hang}"` : ''}${indEnd || a.indentEnd != null ? ` w:end="${Math.round(indEnd * twPerEm)}"` : ''}${hang ? ` w:hanging="${hang}"` : fi > 0 ? ` w:firstLine="${Math.round(fi * 240)}"` : fi < 0 ? ` w:hanging="${Math.round(-fi * 240)}"` : ''}/>`
      )
    r.push(afterIndXml(a.ctxSpace == null && (st?.ctxSpace || st?.ctx) ? { ...a, ctxSpace: true } : a))
    r.push(`<w:jc w:val="${jc === 'right' ? 'start' : jc === 'left' ? 'end' : jc}"/>`)
    r.push(outlineXml(a))
    const font = a.font || (st && st.font)
    const size = a.size || st?.size || meta.styles.heading?.[a.level]?.size
    r.push(rPr([], { font, size }))
    return '<w:pPr>' + r.join('') + '</w:pPr>'
  }
  // רשימות: abstractNum אחד לכל סוג, ומופע num לכל רשימה (התחלה מחדש) או המשך של הקודמת
  const numbering = wordNumbering(),
    listNum = numbering.listNum
  /** @type {[string, any][]} */
  const hints = []
  // סימנייה נסתרת שעוטפת את הפסקה, ורשומה בחלק הנסתר של הקובץ (doc/wordhints.js)
  function hintMark(payload) {
    const k = String(hints.length + 1),
      id = 700000 + hints.length
    hints.push([k, payload])
    return [`<w:bookmarkStart w:id="${id}" w:name="${HINT_MARK}${k}"/>`, `<w:bookmarkEnd w:id="${id}"/>`]
  }
  function para(node, extraInd = 0, prefix = '', num = null) {
    const st = P[node.attrs.style || meta.settings.defaultStyle] || P.body
    const { n: lead, until } = leadOf(meta, node)
    let leadTo = 0
    // עד נקודה: אותו טווח כמו בעורך; אחרת – המילים עם הרווח שאחריהן
    if (until) leadTo = leadRange(node, lead, until)?.to || 0
    else if (lead) {
      let words = 0,
        pos = 0
      node.forEach(c => {
        if (words >= lead) return
        if (c.isText) {
          const m = c.text.match(/\S+\s*/g) || []
          let k = 0
          for (const w of m) {
            if (words >= lead) break
            k += w.length
            words++
          }
          leadTo = pos + k
        }
        pos += c.nodeSize
      })
    }
    const font = node.attrs.font || st.font,
      size = node.attrs.size || st.size
    // אות פתיחה – כמו ב־Word: פסקה משלה עם w:framePr w:dropCap ובה האות (והניקוד שלה), והפסקה ממשיכה בלעדיה
    let drop = ''
    if (node.attrs.dropcap && !prefix && !num && node.firstChild?.isText) {
      const m = node.firstChild.text.match(/^\s*\S[\u0591-\u05C7]*/)
      if (m) {
        const lines = node.attrs.dropcap === true ? 3 : Math.max(2, Math.min(4, +node.attrs.dropcap || 3))
        const pt = size || 12,
          big = Math.round(pt * lines * 1.18 * 2)
        drop = `<w:p><w:pPr><w:framePr w:dropCap="drop" w:lines="${lines}" w:wrap="around" w:vAnchor="text" w:hAnchor="text"/><w:bidi/><w:spacing w:before="0" w:after="0" w:line="${Math.round(pt * lines * 1.18 * 20)}" w:lineRule="exact"/></w:pPr>${textRun(m[0].trim(), node.firstChild.marks, { font, size: big / 2 })}</w:p>`
        node = node.cut(m[0].length)
        if (leadTo) leadTo = Math.max(0, leadTo - m[0].length)
      }
    }
    const fl = takeFloat()
    // רמז לרושם: עיצוב בלי מקבילה ב־Word נשמר בחלק נסתר, וסימנייה נסתרת עוטפת את הפסקה (doc/wordhints.js)
    const a = node.attrs
    const fi = a.firstIndent ?? st.firstIndent
    const hang =
      (a.indent2 ?? st.indent2) && !num && !fi && !extraInd
        ? indent2Hanging(node.textContent, s => measurePt(s, font || P.body.font, size || P.body.size))
        : 0
    const ha = hintAttrs(a)
    let open = '',
      close = ''
    if (ha || hang) {
      // at – ההזחה מההתחלה שנכתבה עם הקירוב; בקריאה בודקים שגם היא לא השתנתה ב־Word
      const at = Math.round((a.indent ?? st.indent ?? 0) * 240) + hang
      ;[open, close] = hintMark({ ...(ha ? { a: ha } : {}), ...(hang ? { hang, at, i: a.indent ?? null } : {}) })
    }
    // הדיבור המתחיל: סגנון התו "מילה פותחת" ועיצוב הסגנון של הפסקה (editor/plugins.js leadLook)
    const look = leadLook(meta, node)
    const leadEx = {
      font: look.font || font,
      size: look.scale !== 1 ? (size || styleOf(meta, node)?.size || 12) * look.scale : size,
      bold: look.bold
    }
    return (
      drop +
      refs.wrapPara(
        `<w:p>${pPr(node, { indent: extraInd, num, hang })}${open}${fl}${prefix ? textRun(prefix + ' ', [], { font, size, bold: true }) : ''}${inline(node, { font, size }, leadTo, leadEx)}${close}</w:p>`,
        node.attrs.id
      )
    )
  }
  function block(n, depth = 0) {
    const t = n.type.name
    if (t === 'paragraph') return para(n, depth * 1.5, (num.paras && num.paras.get(n.attrs.id)) || '')
    if (t === 'heading') {
      const h = meta.styles.heading[n.attrs.level] || {}
      const pre = num.heads.get(n.attrs.id)
      const fl = takeFloat()
      const ha = hintAttrs(n.attrs)
      const [open, close] = ha ? hintMark({ a: ha }) : ['', '']
      return refs.wrapPara(
        `<w:p>${pPr(n, { style: 'Heading' + n.attrs.level })}${open}${fl}${pre ? textRun(pre + ' ', [], { font: h.font, size: h.size, bold: true }) : ''}${inline(n, { font: h.font, size: h.size, bold: true })}${close}</w:p>`,
        n.attrs.id
      )
    }
    if (t === 'ordered_list' || t === 'bullet_list') {
      // מספור אוטומטי אמיתי של Word (numbering.xml): הרשימה נשארת ממוספרת גם כשעורכים אותה ב־Word
      const kind = t === 'bullet_list' ? 'bullet' : n.attrs.kind || 'decimal'
      const numId = listNum(
        kind,
        t === 'ordered_list' ? n.attrs.order || 1 : 1,
        t === 'ordered_list' && n.attrs.cont,
        depth
      )
      let s = ''
      n.forEach(item => {
        liIdx++
        item.forEach((c, o, i) => {
          s +=
            i === 0 && c.type.name === 'paragraph'
              ? para(c, 0, '', { numId, ilvl: Math.min(depth, 8) })
              : block(c, depth + 1)
        })
      })
      return s
    }
    if (t === 'blockquote') {
      let s = ''
      n.forEach(c => {
        s += block(c, depth + 1)
      })
      return s
    }
    if (t === 'page_break') return '<w:p><w:r><w:br w:type="page"/></w:r></w:p>'
    if (t === 'column_break') return '<w:p><w:r><w:br w:type="column"/></w:r></w:p>'
    if (t === 'section_break') return '' // נכתב כ־w:sectPr בסוף המקטע הקודם (למטה)
    if (t === 'divider')
      return `<w:p><w:pPr><w:bidi/><w:jc w:val="center"/></w:pPr>${textRun(n.attrs.caption || NEW_LOOKS.has(n.attrs.kind) ? dividerText(n) : n.attrs.kind === 'stars' ? '✻   ✻   ✻' : '❦', [], {})}</w:p>`
    if (t === 'toc') return refs.toc(n, (x, e) => textRun(x, [], e || {})) // שדה TOC עם האפשרויות
    if (t === 'index_block') return refs.index(n, (x, e) => textRun(x, [], e || {}))
    if (t === 'image') return image(n)
    // דף שער: עמוד משלו, התוכן כשליש מהעמוד למטה
    if (t === 'title_page') {
      let out = '',
        i = 0
      n.forEach(c => {
        let x = para(c)
        if (i++ === 0)
          x = x
            .replace('<w:pPr>', `<w:pPr>${n === doc.firstChild ? '' : '<w:pageBreakBefore/>'}`)
            .replace(
              /<w:spacing w:before="\d+"/,
              `<w:spacing w:before="${Math.round((pg.h - pg.top - pg.bottom) * 56.7 * 0.28)}"`
            )
        out += x
      })
      return out + '<w:p><w:r><w:br w:type="page"/></w:r></w:p>'
    }
    if (t === 'table') return writeTable(n, block)
    return ''
  }
  // תמונות: מוטמעות בקובץ (רק תמונות מקומיות מסוג data:)
  const images = wordImages(meta.layout.page, (...a) => textRun(...a)),
    image = images.image,
    takeFloat = images.takeFloat
  const pg = meta.layout.page
  const tw = mm => Math.round((mm / 25.4) * 1440)
  let body = ''
  // מקטעים כמו ב־Word. run = המקטע שנכתב עכשיו; בסופו w:sectPr בפסקה האחרונה שלו (doc/sections.js).
  // סגנון עם טורים (st.cols) = מקטע רציף לפניו ואחריו, מסומן בסימנייה נסתרת _ktcols כדי שהקריאה לא תהפוך אותו למעבר מקטע.
  const regular = colsActive(meta),
    baseCols = bodyCols(meta),
    baseGap = meta.layout.body.colGap || null,
    baseRule = !!meta.layout.body.colRule
  let sect0 = { cols: baseCols, gap: baseGap, rule: baseRule, m: {} },
    /** @type {Record<string, any>} */
    run = { start: 'page', ...sect0 },
    bmId = 900000
  const START_W = { odd: 'oddPage', even: 'evenPage', continuous: 'continuous' }
  const marOf = r => ({ ...pg, ...Object.fromEntries(Object.entries(r.m).filter(([, v]) => v != null)) })
  // בפריסת הדפסה – אותם מרחקי כותרת כמו במסך (doc/hfedges.js); בעימוד תורני – כמו קודם
  const hfE = meta.settings?.printLayout === true && !meta.word && !meta.leaflet ? hfEdges(pg) : null
  const pgMarXml = r => {
    const m = marOf(r)
    return `<w:pgMar w:top="${tw(m.top)}" w:right="${tw(m.inner)}" w:bottom="${tw(m.bottom)}" w:left="${tw(m.outer)}" w:header="${tw(hfE ? hfE.head : Math.max(4, m.top - (pg.headerGap ?? m.top / 2)))}" w:footer="${tw(hfE ? hfE.foot : Math.max(4, pg.footerGap ?? m.bottom / 2))}" w:gutter="${tw(pg.gutter || 0)}"/>`
  }
  const typeXml = r => (START_W[r.start] ? `<w:type w:val="${START_W[r.start]}"/>` : '')
  const pnFmtW = /heb/.test(pg.pageNumFmt || 'heb') ? 'hebrew1' : 'decimal'
  let midCount = 0 // מספור העמודים מתחיל במקטע הראשון בלבד, ושאר המקטעים ממשיכים
  const pnXml = first => `<w:pgNumType w:fmt="${pnFmtW}"${first ? ` w:start="${pg.firstPage || 1}"` : ''}/>`
  const colsXml = r =>
    r.cols > 1 ? `<w:cols w:num="${r.cols}" w:space="${tw(r.gap || 4)}"${r.rule ? ' w:sep="1"' : ''}/>` : '' // w:sep – קו בין הטורים
  const midSect = r =>
    `<w:sectPr><!--KTHF-->${typeXml(r)}<w:pgSz w:w="${tw(pg.w)}" w:h="${tw(pg.h)}"${pg.w > pg.h ? ' w:orient="landscape"' : ''}/>${pgMarXml(r)}${pnXml(midCount++ === 0)}${colsXml(r)}<w:bidi/></w:sectPr>`
  const closeRun = styleMark => {
    if (!body) return
    const xml = midSect(run)
    const k = Math.max(body.lastIndexOf('<w:p>'), body.lastIndexOf('<w:p '))
    const seg = k >= 0 ? body.slice(k) : '',
      pe = seg.indexOf('</w:pPr>')
    if (body.endsWith('</w:p>') && pe >= 0 && !/<w:p[ >]/.test(seg.slice(1)) && !seg.includes('<w:sectPr'))
      body = body.slice(0, k) + seg.slice(0, pe) + xml + seg.slice(pe)
    else body += `<w:p><w:pPr>${xml}</w:pPr></w:p>`
    // _ktcols = נסגר מקטע של סגנון; _ktcolb = נסגר קטע של גוף החיבור (לפני סגנון או איזון בסוף) – כדי שהקריאה תדע מהם טורי הגוף
    if (styleMark) {
      const id = bmId++,
        nm = run.cols !== sect0.cols ? '_ktcols' : '_ktcolb'
      body =
        body.slice(0, -6) + `<w:bookmarkStart w:id="${id}" w:name="${nm}${id}"/><w:bookmarkEnd w:id="${id}"/></w:p>`
    }
  }
  doc.forEach(n => {
    const t = n.type.name
    if (t === 'section_break') {
      const a = n.attrs
      closeRun(false)
      sect0 = {
        cols: a.cols ?? baseCols,
        gap: a.colGap ?? baseGap,
        rule: a.colRule ?? baseRule,
        m: { top: a.top, bottom: a.bottom, inner: a.inner, outer: a.outer }
      }
      run = { start: body ? a.start || 'page' : 'page', ...sect0 }
      return
    }
    const stCols = !regular
      ? null
      : t === 'paragraph'
        ? meta.styles.para?.[n.attrs.style || meta.settings.defaultStyle || 'body']?.cols
        : t === 'heading'
          ? meta.styles.heading?.[n.attrs.level]?.cols
          : null // גם כותרת
    // טורים לפסקה (attrs.cols) גוברים על הסגנון. מקטע של פסקה לא מסומן (_ktcol*), ולכן בקריאה הוא נהפך למעבר מקטע רציף
    const pCols = regular ? n.attrs?.cols || null : null
    const want = pCols || stCols || sect0.cols,
      src = pCols ? 'para' : stCols ? 'style' : 'body'
    if (want !== run.cols) {
      if (body) {
        closeRun(run.src !== 'para' && src !== 'para')
        run = { ...sect0, start: 'continuous', cols: want, src }
      } else {
        run.cols = want
        run.src = src
      }
    }
    body += block(n)
  })
  {
    const fr = takeFloat()
    if (fr) body += `<w:p>${fr}</w:p>`
  }
  // אין מעבר מקטע לאיזון בלבד – מעברים רק היכן שמספר הטורים משתנה (גם בסוף: סגנון בטורים שאינם של הגוף)
  if (run.cols > 1 && body && run.cols !== sect0.cols) {
    closeRun(run.src !== 'para')
    run = { ...sect0, start: 'continuous' }
  }
  // סדרות הערות בסוף
  for (const g of groups) {
    const ids = g.ids.filter(id => modeOf(g.sys.id) === 'end')
    if (!ids.length) continue
    body += `<w:p><w:pPr><w:pStyle w:val="Heading2"/><w:bidi/><w:jc w:val="center"/></w:pPr>${textRun(g.sys.name, [], { bold: true })}</w:p>`
    for (const id of ids) {
      const b = bm++
      const l = num.labels.get(id)
      const noteFont = P.note || P.body
      body += `<w:p><w:pPr><w:bidi/><w:jc w:val="both"/><w:spacing w:after="60"/></w:pPr><w:bookmarkStart w:id="${b}" w:name="n_${X(id)}"/><w:hyperlink w:anchor="r_${X(id)}"><w:r>${rPr([], { bold: true, color: '7A4B12', font: noteFont.font, size: noteFont.size })}<w:t xml:space="preserve">${X(l.label || '↩')}</w:t></w:r></w:hyperlink><w:bookmarkEnd w:id="${b}"/>${textRun(' ', [], {})}${inline(byId.get(id), { font: noteFont.font, size: noteFont.size })}</w:p>`
    }
  }
  // כותרת עליונה ומספרי עמודים כמו בעימוד
  const fnSys = meta.systems.find(s => modeOf(s.id) === 'footnote')
  const fnFmt = fnSys && /heb/.test(fnSys.markFmt || '') ? 'hebrew1' : 'decimal'
  const enSys = meta.systems.find(s => modeOf(s.id) === 'endnote')
  const enFmt = enSys && /heb/.test(enSys.markFmt || '') ? 'hebrew1' : 'decimal'
  const headFoot = wordHeadersFooters(meta, textRun),
    { hfRefs, firstDiff } = headFoot
  const sect = `<w:sectPr>${hfRefs}<w:footnotePr><w:numFmt w:val="${fnFmt}"/></w:footnotePr><w:endnotePr><w:numFmt w:val="${enFmt}"/></w:endnotePr>${typeXml(run)}<w:pgSz w:w="${tw(pg.w)}" w:h="${tw(pg.h)}"${pg.w > pg.h ? ' w:orient="landscape"' : ''}/>${pgMarXml(run)}${pnXml(midCount === 0)}${colsXml(run)}${doc.firstChild?.type.name === 'title_page' || (firstDiff && run.start !== 'continuous') ? '<w:titlePg/>' : ''}<w:bidi/></w:sectPr>`
  body = body.replace(/<!--KTHF-->/g, hfRefs)
  // רק במקטע שמתחיל עמוד חדש – לא במקטע רציף (וגם לא בריצת טורים של סגנון), שם "עמוד ראשון" היה מעלים כותרת באמצע עמוד
  if (firstDiff)
    body = body.replace(/(<w:sectPr>(?:(?!<\/w:sectPr>).)*?)<w:bidi\/><\/w:sectPr>/g, (m, a) =>
      a.includes('w:val="continuous"') ? m : a + '<w:titlePg/><w:bidi/></w:sectPr>'
    ) // עמוד ראשון שונה בכל מקטע   // כותרות עליונות/תחתונות בכל מקטע
  // הערות שוליים בטורים: Word 2013 ואילך קורא את w15:footnoteColumns בסוף כל sectPr; גרסאות ישנות מדלגות (mc:Ignorable)
  const foot = meta.systems?.find(s => s.role === 'foot'),
    footCols = Math.min(3, Math.round(+(foot ? noteColsOf(meta, foot) : meta.settings?.footCols) || 1))
  let sectXml = sect
  if (footCols > 1) {
    const fc = `<w15:footnoteColumns w:val="${footCols}"/></w:sectPr>`
    body = body.replace(/<\/w:sectPr>/g, fc)
    sectXml = sect.replace('</w:sectPr>', fc)
  }
  const NS =
    'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"'
  const NS15 =
    footCols > 1
      ? ' xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" xmlns:w15="http://schemas.microsoft.com/office/word/2012/wordml" mc:Ignorable="w15"'
      : ''
  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${NS}${NS15}><w:body>${body}${sectXml}</w:body></w:document>`
  let fnXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:footnotes ${NS}><w:footnote w:type="separator" w:id="-1"><w:p><w:r><w:separator/></w:r></w:p></w:footnote><w:footnote w:type="continuationSeparator" w:id="0"><w:p><w:r><w:continuationSeparator/></w:r></w:p></w:footnote>`
  inNotes = true
  refs.setPart('footnotes')
  for (let i = 0; i < footnotes.length; i++) {
    const f = footnotes[i]
    const noteFont = P.note || P.body
    fnXml += `<w:footnote w:id="${f.fid}"><w:p><w:pPr><w:pStyle w:val="${noteStyle(f.n.attrs.sys) || 'FootnoteText'}"/><w:bidi/><w:jc w:val="both"/></w:pPr>${f.mark ? markInNote(refStyle(f.n.attrs.sys), f.mark.note) : `<w:r><w:rPr><w:rStyle w:val="${refStyle(f.n.attrs.sys)}"/><w:rtl/></w:rPr><w:footnoteRef/></w:r>`}${textRun(' ', [], {})}${inline(f.n, { font: noteFont.font, size: noteFont.size })}</w:p></w:footnote>`
  }
  fnXml += '</w:footnotes>'
  refs.setPart('endnotes')
  let enXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:endnotes ${NS}><w:endnote w:type="separator" w:id="-1"><w:p><w:r><w:separator/></w:r></w:p></w:endnote><w:endnote w:type="continuationSeparator" w:id="0"><w:p><w:r><w:continuationSeparator/></w:r></w:p></w:endnote>`
  for (let i = 0; i < endnotes.length; i++) {
    const f = endnotes[i],
      noteFont = P.note || P.body
    enXml += `<w:endnote w:id="${f.eid}"><w:p><w:pPr><w:pStyle w:val="${noteStyle(f.n.attrs.sys) || 'EndnoteText'}"/><w:bidi/><w:jc w:val="both"/></w:pPr>${f.mark ? markInNote(refStyle(f.n.attrs.sys), f.mark.note) : `<w:r><w:rPr><w:rStyle w:val="${refStyle(f.n.attrs.sys)}"/><w:rtl/></w:rPr><w:endnoteRef/></w:r>`}${textRun(' ', [], {})}${inline(f.n, { font: noteFont.font, size: noteFont.size })}</w:p></w:endnote>`
  }
  enXml += '</w:endnotes>'
  refs.setPart('document')
  const stylesXml = wordStyles(meta, { NS, mf, modeOf, sysKey })
  return packDocx(meta, opts, {
    NS,
    documentXml,
    stylesXml,
    fnXml,
    enXml,
    refs,
    comments,
    headFoot,
    numbering,
    images,
    groups,
    modeOf,
    hints
  })
}

// ציון ביאור בייצוא לפי מיקום הציון של המערכת
function markRunProps(sys) {
  const m = markPlacement(sys)
  return {
    sup: m.pos === 'super',
    sub: m.pos === 'sub',
    raisePt: m.pos === 'half' ? 3 : 0,
    bold: m.weight === 700,
    color: sys.markColor === 'system' ? String(sys.color || '#7A4B12').replace('#', '') : '7A4B12'
  }
}
