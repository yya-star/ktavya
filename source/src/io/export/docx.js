// @ts-check
import { wordRuns } from './docxRuns.js'
import { wordKind } from '../../doc/notenumbers.js'
import { writeTable } from './docxtable.js'
import { lookStyles } from './docxtablelook.js'
// ייצוא DOCX (exportDOCX ומאפייני ריצה): גוף המסמך – ריצות, פסקאות, בלוקים, מקטעים, הערות שוליים/סיום.
import { dividerWriter } from './docxdivider.js'
import { leadOf, leadRange, leadLook, styleOf } from '../../editor/plugins.js'
import { markPlacement } from '../../doc/docstyles.js'
import { exportTree } from './notePlan.js'
import { notesBySystem } from './text.js'
import { bodyCols, colsActive } from '../../doc/sections.js'
import { wordRefs } from './docxrefs.js'
import { captionParagraph, citeField, seqField, xeField } from './docxfields.js'
import { isCaptionPara } from '../../doc/captions.js'
import { notePropsXml, numberedBy } from './docxnoteprops.js'
import { wordComments } from './docxcomments.js'
import { frameXml } from './docxframe.js'
import { X } from './xmlesc.js'
import { W14_NS } from '../shapes/art.js'
import { noteColsOf } from '../../doc/model.js'
import { bodyStyle } from '../../doc/bodylook.js'
import { widowXml, lineMinAttr, afterIndXml, outlineXml } from './docxpara.js'
import { wordNumbering } from './docxnumbering.js'
import { resolveLists } from '../../doc/listlabels.js'
import { cellLines, noteLines } from '../../doc/flatlines.js'
import { resolveRows } from '../../doc/flatrows.js'
import { markText } from '../../doc/flatlist.js'
import { hasItems, itemSign, lineEnd, noteParagraphs } from './docxnotelist.js'
import { wordImages } from './docximages.js'
import { hasChapter, headerSets, wordHeads } from './docxheads.js'
import { ornateBorder } from './docxborderart.js'
import { TITLE_EDGE, titleWriter } from './docxtitle.js'
import { lookWriter } from './docxheading.js'
import { columnRoom, fillSections, sectionPart, sectionWriter } from './docxsection.js'
import { backgroundXml } from './docxdecor.js'
import { wordStyles } from './docxstyles.js'
import { changeOf } from '../../editor/track/marks.js'
import { lineSigns, startChanges, trackEnd, trackNumber, trackObject, trackRuns, trackedForWord } from './docxtrack.js'
import { WORD_FONTS } from '../wordfonts.js'
import { measurePt } from './textwidth.js'
import { ownIn } from '../../ornaments/own.js'
import { hangOf, hangPrefix } from '../../doc/hangindent.js'
import { packDocx, KTAVYA_NS } from './docxpackage.js'
import { hintAttrs, indent2Hanging, HINT_MARK, CAP_MARK } from '../../doc/wordhints.js'

export { KTAVYA_NS }

// ---------- DOCX ----------

export function exportDOCX(doc, meta, opts = {}) {
  const mode = opts.modes || {} // sysId -> end | footnote | inline | omit
  doc = trackedForWord(exportTree(doc, mode))
  startChanges()
  const { num, byId, groups } = notesBySystem(doc, meta)
  const modeOf = sid => {
    if (mode[sid]) return mode[sid]
    return wordKind(meta, meta.systems.find(s => s.id === sid) || {})
  }
  const refs = wordRefs(doc, meta) // קישורים, סימניות, הפניות, מפתח ותוכן עניינים
  const comments = wordComments(doc, meta) // הערות מגיה
  let inNotes = false // בזמן כתיבת הערות השוליים והסיום
  /** @type {any[] | null} */
  let noteItems = null // הפריטים שנשארו בהערה שיש בה רשימה
  const footnotes = [],
    endnotes = []
  // גשר ל־Word – לכל מערכת סגנון משלה בהערות השוליים/הסיום ("רושם – <שם המערכת>"), כדי שבייבוא חזרה כל הערה תחזור למערכת שלה
  const sysKey = sid => String(sid).replace(/[^A-Za-z0-9]/g, '') || 'x'
  const noteStyle = sid => (meta.systems.some(s => s.id === sid) ? 'KtavyaNote_' + sysKey(sid) : null)
  const refStyle = sid =>
    meta.systems.some(s => s.id === sid)
      ? 'KtavyaRef_' + sysKey(sid)
      : modeOf(sid) === 'endnote'
        ? 'EndnoteReference'
        : 'FootnoteReference'
  const P = meta.styles.para,
    base = bodyStyle(meta)

  const FMAP = opts.mapFonts ? WORD_FONTS : {}
  const mf = f => (f && FMAP[f]) || f
  const { rPr, textRun } = wordRuns(meta, mf)
  function inline(node, extra = {}, leadTo = 0, leadEx = null) {
    let out = ''
    let pos = 0
    const caption = refs.captionParts(node.attrs.id)
    node.forEach(c => {
      const isLead = pos < leadTo
      const ex = isLead ? leadEx || { ...extra, bold: true } : extra
      if (c.isText) out += comments.before(node, pos)
      if (c.isText) {
        const link = c.marks.find(m => m.type.name === 'link')
        const k = leadTo - pos
        const runs =
          isLead && k < c.text.length
            ? textRun(c.text.slice(0, k), c.marks, ex) + textRun(c.text.slice(k), c.marks, extra)
            : textRun(c.text, c.marks, ex)
        out += trackRuns(c, link ? refs.hyperlink(link, runs) : runs)
      } else if (c.type.name === 'hard_break')
        out += noteItems ? lineEnd(lineSigns(c)) : trackRuns(c, '<w:r><w:br/></w:r>')
      else if (c.type.name === 'list_mark')
        // מספר שנמחק במעקב: השורה כבר אינה פריט
        out += !noteItems
          ? trackRuns(c, textRun(markText(c.attrs.li), c.marks, ex))
          : changeOf(c, 'del')
            ? ''
            : itemSign(numbering.numberOfItem(noteItems.shift()))
      else {
        const field = t => textRun(t, c.marks, ex)
        if (c.type.name === 'xref') out += trackRuns(c, refs.xref(c, field))
        else if (c.type.name === 'seq') out = caption.number(out + trackRuns(c, seqField(c.attrs, field)))
        else if (c.type.name === 'cite') out += trackRuns(c, citeField(c.attrs, field))
        else if (c.type.name === 'index_entry') out += trackRuns(c, xeField(c.attrs))
        else if (c.type.name === 'inline_image')
          // להערות של Word יש רשימת קבצים משלהן; בתוך הערה נכתב רק ציון
          out += trackRuns(c, inNotes ? textRun('[תמונה]', c.marks, ex) : images.inline(c))
        else if (c.type.name === 'note') out += trackRuns(c, noteRef(c))
      }
      if (c.isText) out += comments.after(node, pos)
      pos += c.nodeSize
    })
    return caption.end(out)
  }
  /** הפסקאות של הערה ב־Word. בהערה שיש בה רשימה כל שורה היא פסקה @param {any} n @param {string} kind */
  function noteBody(n, kind) {
    const font = P.note || base,
      own = noteStyle(n.attrs.sys),
      style = own || (kind === 'footnote' ? 'FootnoteText' : 'EndnoteText')
    noteItems = hasItems(n) ? resolveRows(noteLines(n)).filter(Boolean) : null
    const xml = inline(n, { font: font.font, size: font.size, inStyle: !!own })
    noteItems = null
    return noteParagraphs(xml, style, noteMark(n, kind) + textRun(' ', [], {}))
  }
  // הציון בגוף, או בהערה עצמה (id ריק). הערה עם סימן משלה: Word מציג את הטקסט שאחרי הציון ולא סופר אותה
  function noteMark(n, kind, id = null) {
    const own = n.attrs.mark ? `<w:t>${X(n.attrs.mark)}</w:t>` : '',
      ref =
        id == null
          ? own || `<w:${kind}Ref/>`
          : `<w:${kind}Reference${own ? ' w:customMarkFollows="1"' : ''} w:id="${id}"/>${own}`
    return `<w:r><w:rPr><w:rStyle w:val="${refStyle(n.attrs.sys)}"/><w:rtl/></w:rPr>${ref}</w:r>`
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
    if (m === 'inline' || (inNotes && (m === 'footnote' || m === 'endnote'))) return nested(n)
    if (m === 'footnote') {
      const fid = footnotes.length + 1
      footnotes.push({ fid, n })
      return noteMark(n, 'footnote', fid)
    }
    if (m === 'endnote') {
      const eid = endnotes.length + 1
      endnotes.push({ eid, n })
      return noteMark(n, 'endnote', eid)
    }
    const b = refs.bookmarkId()
    const lab = l ? l.mark || '*' : '*'
    return `<w:bookmarkStart w:id="${b}" w:name="r_${X(id)}"/><w:hyperlink w:anchor="n_${X(id)}"><w:r>${rPr([], markRunProps(meta.systems.find(s => s.id === n.attrs.sys) || {}))}<w:t xml:space="preserve">${X(lab)}</w:t></w:r></w:hyperlink><w:bookmarkEnd w:id="${b}"/>`
  }
  // ביאור בתוך הטקסט: גם כשהוא בתוך הערה שיש בה רשימה, השורות שלו נשארות בשורה
  function nested(n) {
    const outer = noteItems
    noteItems = null
    const xml = textRun(' (', [], {}) + inline(n, { size: 10 }) + textRun(')', [], {})
    noteItems = outer
    return xml
  }
  function pPr(node, opts2 = {}) {
    const a = node.attrs || {}
    const st = node.type.name === 'paragraph' ? P[a.style || meta.settings.defaultStyle] || base : null
    // הסגנון שממנו הריווח, ההזחות והמסגרת: של הפסקה או של הכותרת
    const own = st || (node.type.name === 'heading' && meta.styles.heading[a.level]) || null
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
    if (a.noLineNum) r.push('<w:suppressLineNumbers/>')
    r.push(frameXml(a, own)) // גבול, הצללה, תחנות טאב (io/export/docxframe.js)
    r.push(a.dir === 'ltr' ? '<w:bidi w:val="0"/>' : '<w:bidi/>')
    const sa = a.spaceAfter ?? (st ? st.spaceAfter : (own?.spaceAfter ?? 6))
    const lh = a.lineHeight || own?.lh || 1.3
    const drop = num.drops.get(a.id),
      sb = opts2.before ?? (drop ? (drop * 72) / 25.4 : (a.spaceBefore ?? own?.spaceBefore ?? 0))
    // ריווח מדויק (lineExact) ← w:lineRule="exact"; הזחה תלויה ← w:hanging
    const line = a.lineExact
      ? `w:line="${Math.round(a.lineExact * 20)}" w:lineRule="exact"`
      : a.lineMin
        ? lineMinAttr(a)
        : `w:line="${Math.round(lh * 200)}" w:lineRule="auto"`
    r.push(`<w:spacing w:before="${Math.round(sb * 20)}" w:after="${Math.round(sa * 20)}" ${line}/>`)
    const ind = (a.indent ?? own?.indent ?? 0) + (opts2.indent || 0)
    const twPerEm = 20 * (a.size || st?.size || meta.styles.heading?.[a.level]?.size || 12)
    const fi = a.firstIndent != null ? a.firstIndent : (st && st.firstIndent) || 0
    const indEnd = a.indentEnd ?? own?.indentEnd ?? 0 // הזחה מהסוף
    // הזחת שורה שנייה (שאין לה מקבילה ב־Word) נכתבת בקירוב: הזחה תלויה ברוחב המילה הראשונה
    const hang = opts2.hang && !opts2.num && !fi ? opts2.hang : 0
    if ((!opts2.num && (ind || fi || indEnd || hang)) || a.indent != null || a.indentEnd != null)
      r.push(
        `<w:ind${!opts2.num || a.indent != null ? ` w:start="${Math.round(ind * (hang ? 240 : twPerEm)) + hang}"` : ''}${indEnd || a.indentEnd != null ? ` w:end="${Math.round(indEnd * twPerEm)}"` : ''}${hang ? ` w:hanging="${hang}"` : fi > 0 ? ` w:firstLine="${Math.round(fi * 240)}"` : fi < 0 ? ` w:hanging="${Math.round(-fi * 240)}"` : ''}/>`
      )
    r.push(afterIndXml(a.ctxSpace == null && (st?.ctxSpace || st?.ctx) ? { ...a, ctxSpace: true } : a))
    r.push(
      `<w:jc w:val="${jc === 'right' || jc === 'left' ? ((jc === 'left') === (a.dir === 'ltr') ? 'start' : 'end') : jc}"/>`
    )
    r.push(outlineXml(a))
    const font = a.font || (st && st.font)
    const size = a.size || st?.size || meta.styles.heading?.[a.level]?.size
    r.push(trackEnd(node, rPr([], { font, size })))
    return '<w:pPr>' + r.join('') + '</w:pPr>'
  }
  // רשימות: abstractNum אחד לכל סוג, ומופע num לכל רשימה (התחלה מחדש) או המשך של הקודמת
  const numbering = wordNumbering(),
    // לפי הסדר שבו הם נכתבים: הרשימות, והפריטים שבתאי הטבלאות
    lists = resolveLists(doc).lists,
    items = resolveRows(cellLines(doc)).filter(Boolean)
  /** @type {[string, any][]} */
  const hints = []
  /** סימנייה נסתרת שמחברת פסקה לרמז שלה @param {any} hint @returns {[string, string]} */
  const hinted = hint => {
    const k = String(hints.length + 1),
      id = refs.bookmarkId()
    hints.push([k, hint])
    return [`<w:bookmarkStart w:id="${id}" w:name="${HINT_MARK}${k}"/>`, `<w:bookmarkEnd w:id="${id}"/>`]
  }
  /** אות פתיחה במסגרת מעוטרת, ומספר השורות שלה @param {number} lines */
  const capMark = lines => {
    const id = refs.bookmarkId()
    return `<w:bookmarkStart w:id="${id}" w:name="${CAP_MARK}${lines}_${id}"/><w:bookmarkEnd w:id="${id}"/>`
  }
  const looks = lookWriter({ meta, measure: measurePt })
  // פסקה שעומדת ישר בגוף החיבור: רק שם רוחב הטור ידוע, ורק שם נכתב ציור של כותרת
  let inBody = false
  // הזחה תלויה לפי הטקסט (doc/hangindent.js): ב־Word – הזחה תלויה קבועה, ברוחב הטקסט שלפניה. אותו גבול כמו בעימוד
  const hangWidth = (node, value, leadTo, widthOf) => {
    const parts = node.attrs.dropcap ? null : hangPrefix(node, value, leadTo)
    if (!parts) return 0
    const look = leadLook(meta, node),
      size = node.attrs.size || styleOf(meta, node)?.size || base.size,
      font = look.font || node.attrs.font || styleOf(meta, node)?.font || base.font,
      width = measurePt(parts[0], font, size * look.scale, look.bold) + widthOf(parts[1]),
      { w, inner, outer } = meta.layout.page
    return width > ((w - inner - outer) / 25.4) * 72 * 0.65 ? 0 : Math.round(width * 20)
  }
  function para(node, extraInd = 0, prefix = '', num = null) {
    const st = P[node.attrs.style || meta.settings.defaultStyle] || base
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
          big = Math.round(pt * lines * 1.18 * 2),
          // מסגרת מעוטרת: האות באמצע תיבה עם גבול והצללה (docxheading.js)
          cap = looks.cap(m[0].trim(), {
            ...{ look: node.attrs.capLook, lines, size: pt, font: font || base.font },
            ...{ lh: node.attrs.lineHeight || st.lh || 1.3, ltr: node.attrs.dir === 'ltr' }
          }),
          plain = `<w:framePr w:dropCap="drop" w:lines="${lines}" w:wrap="around" w:vAnchor="text" w:hAnchor="text"/><w:bidi/><w:spacing w:before="0" w:after="0" w:line="${Math.round(pt * lines * 1.18 * 20)}" w:lineRule="exact"/>`
        drop = `<w:p><w:pPr>${cap?.props || plain}</w:pPr>${textRun(m[0].trim(), node.firstChild.marks, { font, size: cap?.size || big / 2, color: cap?.color, bold: !!cap })}${cap ? capMark(lines) : ''}</w:p>`
        node = node.cut(m[0].length)
        if (leadTo) leadTo = Math.max(0, leadTo - m[0].length)
      }
    }
    const fl = takeFloat()
    // רמז לרושם: עיצוב בלי מקבילה ב־Word נשמר בחלק נסתר, וסימנייה נסתרת עוטפת את הפסקה (doc/wordhints.js)
    const a = node.attrs
    const fi = a.firstIndent ?? st.firstIndent
    const second = a.indent2 ?? st.indent2,
      widthOf = s => measurePt(s, font || base.font, size || base.size)
    const hang =
      !second || num || fi || extraInd
        ? 0
        : hangOf(second)
          ? hangWidth(node, second, leadTo, widthOf)
          : indent2Hanging(node.textContent, widthOf)
    const ha = hintAttrs(a)
    let open = '',
      close = ''
    if (ha || hang) {
      // at – ההזחה מההתחלה שנכתבה עם הקירוב; בקריאה בודקים שגם היא לא השתנתה ב־Word
      const at = Math.round((a.indent ?? st.indent ?? 0) * 240) + hang
      ;[open, close] = hinted({ ...(ha ? { a: ha } : {}), ...(hang ? { hang, at, i: a.indent ?? null } : {}) })
    }
    // הדיבור המתחיל: סגנון התו "מילה פותחת" ועיצוב הסגנון של הפסקה (editor/plugins.js leadLook)
    const look = leadLook(meta, node)
    const leadEx = {
      font: look.font || font,
      size: look.scale !== 1 ? (size || styleOf(meta, node)?.size || 12) * look.scale : size,
      bold: look.bold,
      look: { ...st, bold: false }
    }
    return (
      drop +
      refs.wrapPara(
        `<w:p>${pPr(node, { indent: extraInd, num, hang, style: isCaptionPara(node) ? 'Caption' : null })}${open}${fl}${refs.numberMark(node.attrs.id, prefix ? trackNumber(node, textRun(prefix + ' ', [], { font, size, bold: true, look: st })) : '')}${inline(node, { font, size, look: st }, leadTo, leadEx)}${close}</w:p>`,
        node.attrs.id
      )
    )
  }
  function block(n, depth = 0) {
    const t = n.type.name
    if (n.attrs.li && items.length) return para(n, 0, '', numbering.numberOfItem(/** @type {any} */ (items.shift())))
    if (t === 'paragraph') return para(n, depth * 1.5, (num.paras && num.paras.get(n.attrs.id)) || '')
    if (t === 'heading') {
      const h = meta.styles.heading[n.attrs.level] || {}
      const pre = num.heads.get(n.attrs.id),
        drop = num.drops.get(n.attrs.id),
        art = inBody
          ? looks.heading(n, {
              ...{ pre: pre ? pre + ' ' : '', room: columnRoom(run, pg), drop: drop ? (drop * 72) / 25.4 : 0 }
            })
          : null,
        look = { font: h.font, size: h.size, bold: h.bold !== false, look: art?.look || h }
      const fl = takeFloat(),
        // "אות פתיחה גדולה": האות הראשונה בשורה, כמו על המסך – גם כשהיא של המספר
        number = big =>
          big ? textRun(pre[0], [], big) + textRun(pre.slice(1) + ' ', [], look) : textRun(pre + ' ', [], look),
        [open, close] = art ? hinted({ h: art.hint }) : ['', ''],
        big = art?.first ? { ...look, size: art.first } : null
      return refs.wrapPara(
        `<w:p>${pPr(art?.node || n, { style: 'Heading' + n.attrs.level, before: art?.before })}${open}${art?.art || ''}${fl}${refs.numberMark(n.attrs.id, pre ? trackNumber(n, number(big)) : '')}${inline(n, look, big && !pre ? 1 : 0, big)}${close}</w:p>`,
        n.attrs.id
      )
    }
    if (t === 'ordered_list' || t === 'bullet_list') {
      // מספור אוטומטי אמיתי של Word (numbering.xml): הרשימה נשארת ממוספרת גם כשעורכים אותה ב־Word
      const place = numbering.numberOf(/** @type {any} */ (lists.shift()))
      let s = ''
      n.forEach(item => {
        item.forEach((c, o, i) => {
          s += i === 0 && c.type.name === 'paragraph' ? para(c, 0, '', place) : block(c, depth + 1)
        })
      })
      return s
    }
    if (t === 'title_page') return n.children.map(c => para(c)).join('') // שער בתוך ציטוט; שער רגיל – openTitle
    if (t === 'blockquote') {
      let s = ''
      n.forEach(c => {
        s += block(c, depth + 1)
      })
      return s
    }
    if (t === 'page_break') return floatPara() + trackObject(n, '<w:p><w:r><w:br w:type="page"/></w:r></w:p>')
    if (t === 'column_break') return floatPara() + trackObject(n, '<w:p><w:r><w:br w:type="column"/></w:r></w:p>')
    if (t === 'section_break') return '' // נכתב כ־w:sectPr בסוף המקטע הקודם (למטה)
    if (t === 'divider') return trackObject(n, rules.divider(n, columnRoom(run, pg)))
    if (t === 'toc') return refs.blocks.toc(n, (x, e) => textRun(x, [], e || {})) // שדה TOC עם האפשרויות
    if (t === 'index_block') return refs.blocks.index(n, (x, e) => textRun(x, [], e || {}))
    if (t === 'bib_block') return refs.blocks.bibliography(n, (x, e) => textRun(x, [], e || {}))
    if (t === 'image') {
      const xml = image(n, { cols: run.cols, gap: run.gap }) // ריק – היא עצמה ממתינה לפסקה הבאה
      return xml && floatPara() + trackObject(n, xml)
    }
    if (t === 'table') return floatPara() + writeTable(n, block, null, true)
    return ''
  }
  // תמונות: מוטמעות בקובץ (רק תמונות מקומיות מסוג data:)
  const captionOf = n => captionParagraph(n.attrs, t => textRun(t, [], { size: 10 }), refs.captionMarks(n.attrs.id))
  const images = wordImages(meta.layout.page, (...a) => textRun(...a), null, captionOf, mf),
    image = images.image,
    takeFloat = images.takeFloat
  // תמונה שהטקסט עוטף אותה, ואחריה טבלה, תמונה או מעבר: היא בפסקה משלה, כדי שלא תיכנס לתא הראשון ולא תעבור לעמוד הבא
  const floatPara = () => {
    const float = takeFloat()
    return float && `<w:p><w:pPr><w:bidi/></w:pPr>${float}</w:p>`
  }
  const pg = meta.layout.page
  let body = ''
  // מקטעים כמו ב־Word. run = המקטע שנכתב עכשיו; בסופו w:sectPr בפסקה האחרונה שלו (doc/sections.js).
  // סגנון עם טורים (st.cols) = מקטע רציף לפניו ואחריו, מסומן בסימנייה נסתרת כדי שהקריאה לא תהפוך אותו למעבר מקטע.
  const regular = colsActive(meta),
    baseCols = bodyCols(meta),
    baseGap = meta.layout.body.colGap || null,
    baseRule = !!meta.layout.body.colRule
  const heads = headerSets(ornateBorder(meta)),
    titles = titleWriter({ meta, para, bookmarkId: refs.bookmarkId, measure: measurePt }),
    writeSection = sectionWriter(meta),
    { font, size } = P[meta.settings.defaultStyle] || base,
    rules = dividerWriter({ font, size, textRun, measure: measurePt, bookmarkId: refs.bookmarkId })
  /** @type {Record<string, any>} */
  let sect0 = { cols: baseCols, gap: baseGap, rule: baseRule, set: 0, ...sectionPart({}, pg) },
    /** @type {Record<string, any>} */
    run = { start: 'page', ...sect0 },
    bmId = 900000,
    from = 0 // איפה הרצף מתחיל ב־body
  const numbered = role =>
      numberedBy(
        meta.systems.filter(s => modeOf(s.id) === role + 'note'),
        role,
        id => groups.some(g => g.sys.id === id && g.ids.length)
      ),
    notes = notePropsXml(numbered('foot'), numbered('end'))
  // edge – סימנייה לגבול שאינו מעבר מקטע של הכותב: _ktcols = נסגר מקטע של סגנון; _ktcolb = נסגר קטע של גוף החיבור (לפני
  // סגנון או איזון בסוף) – כדי שהקריאה תדע מהם טורי הגוף; TITLE_EDGE – לפני דף שער ואחריו
  const closeRun = (...edges) => {
    if (!body) return
    const xml = writeSection(run, { notes })
    const k = Math.max(body.lastIndexOf('<w:p>'), body.lastIndexOf('<w:p '))
    const seg = k >= 0 ? body.slice(k) : '',
      pe = seg.indexOf('</w:pPr>')
    if (body.endsWith('</w:p>') && pe >= 0 && !/<w:p[ >]/.test(seg.slice(1)) && !seg.includes('<w:sectPr'))
      body = body.slice(0, k) + seg.slice(0, pe) + xml + seg.slice(pe)
    else body += `<w:p><w:pPr>${xml}</w:pPr></w:p>`
    for (const edge of edges.filter(Boolean)) {
      const id = bmId++
      body =
        body.slice(0, -6) + `<w:bookmarkStart w:id="${id}" w:name="${edge}${id}"/><w:bookmarkEnd w:id="${id}"/></w:p>`
    }
    from = body.length
  }
  const styleEdge = () => (run.cols !== sect0.cols ? '_ktcols' : '_ktcolb')
  // דף שער הוא מקטע לעצמו, ומה שאחריו ממשיך את המקטע שהשער עמד בו
  const openTitle = n => {
    const fresh = body.length === from && !run.title // השער פותח את המקטע
    if (!fresh) closeRun(TITLE_EDGE, run.src === 'style' && '_ktcols')
    const { xml, run: own } = titles.title(n, sect0),
      { start, pnStart = null } = fresh ? run : { start: 'page' }
    if (start === 'continuous') titles.titles.at(-1).sect.start = start // שער תמיד פותח עמוד
    run = {
      ...sect0,
      ...own,
      start: start === 'continuous' ? 'page' : start,
      pnStart,
      set: heads.like(sect0.set, { bare: true })
    }
    sect0 = { ...sect0, set: heads.like(sect0.set, { opening: false }) }
    body += xml
  }
  const afterTitle = () => {
    if (!run.title) return
    closeRun(TITLE_EDGE)
    run = { ...sect0, start: 'page', follows: true }
  }
  doc.forEach(n => {
    const t = n.type.name
    if (t === 'section_break') {
      const a = n.attrs
      body += floatPara()
      closeRun()
      const flows = a.start === 'continuous',
        part = sectionPart(a, pg)
      sect0 = {
        ...(flows ? { ...sect0, m: part.m } : { ...part, set: heads.next(a) }),
        ...{ cols: a.cols ?? baseCols, gap: a.colGap ?? baseGap, rule: a.colRule ?? baseRule }
      }
      run = { ...sect0, start: body ? a.start || 'page' : 'page', pnStart: flows ? null : a.pnStart }
      return
    }
    if (t === 'title_page') {
      body += floatPara()
      return openTitle(n)
    }
    afterTitle()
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
        closeRun(run.src !== 'para' && src !== 'para' ? styleEdge() : '')
        run = { ...sect0, start: 'continuous', cols: want, src }
      } else {
        run.cols = want
        run.src = src
      }
    }
    inBody = t === 'paragraph' || t === 'heading'
    body += block(n)
    inBody = false
  })
  body += floatPara()
  // אין מעבר מקטע לאיזון בלבד – מעברים רק היכן שמספר הטורים משתנה (גם בסוף: סגנון בטורים שאינם של הגוף)
  if (run.cols > 1 && body && run.cols !== sect0.cols) {
    closeRun(run.src !== 'para' ? styleEdge() : '')
    run = { ...sect0, start: 'continuous' }
  }
  // סדרות הערות בסוף
  for (const g of groups) {
    const ids = g.ids.filter(id => modeOf(g.sys.id) === 'end')
    if (!ids.length) continue
    afterTitle()
    body += `<w:p><w:pPr><w:pStyle w:val="Heading2"/><w:bidi/><w:jc w:val="center"/></w:pPr>${textRun(g.sys.name, [], { bold: true })}</w:p>`
    for (const id of ids) {
      const b = refs.bookmarkId()
      const l = num.labels.get(id)
      const noteFont = P.note || base
      body += `<w:p><w:pPr><w:bidi/><w:jc w:val="both"/><w:spacing w:after="60"/></w:pPr><w:bookmarkStart w:id="${b}" w:name="n_${X(id)}"/><w:hyperlink w:anchor="r_${X(id)}"><w:r>${rPr([], { bold: true, color: '7A4B12', font: noteFont.font, size: noteFont.size })}<w:t xml:space="preserve">${X(l.label || '↩')}</w:t></w:r></w:hyperlink><w:bookmarkEnd w:id="${b}"/>${textRun(' ', [], {})}${inline(byId.get(id), { font: noteFont.font, size: noteFont.size })}</w:p>`
    }
  }
  // כותרת עליונה ומספרי עמודים כמו בעימוד
  const headFoot = wordHeads(meta, textRun, heads.sets, hasChapter(doc)),
    sect = fillSections(writeSection(run, { notes }), headFoot.sets)
  body = fillSections(body, headFoot.sets)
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
  // הרחבות של Word 2010 (אפקטים של כתב מעוצב) ושל 2013. גרסאות ישנות מדלגות עליהן
  const extra = [
    ...(images.shapes.any() ? [['w14', W14_NS]] : []),
    ...(footCols > 1 ? [['w15', 'http://schemas.microsoft.com/office/word/2012/wordml']] : [])
  ]
  const NS_MORE = extra.length
    ? ` xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"${extra.map(([p, uri]) => ` xmlns:${p}="${uri}"`).join('')} mc:Ignorable="${extra.map(x => x[0]).join(' ')}"`
    : ''
  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${NS}${NS_MORE}>${backgroundXml(meta)}<w:body>${images.shapes.fill(body)}${sectXml}</w:body></w:document>`
  let fnXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:footnotes ${NS}><w:footnote w:type="separator" w:id="-1"><w:p><w:r><w:separator/></w:r></w:p></w:footnote><w:footnote w:type="continuationSeparator" w:id="0"><w:p><w:r><w:continuationSeparator/></w:r></w:p></w:footnote>`
  inNotes = true
  refs.setPart('footnotes')
  for (let i = 0; i < footnotes.length; i++) {
    const { fid, n } = footnotes[i]
    fnXml += `<w:footnote w:id="${fid}">${noteBody(n, 'footnote')}</w:footnote>`
  }
  fnXml += '</w:footnotes>'
  refs.setPart('endnotes')
  let enXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:endnotes ${NS}><w:endnote w:type="separator" w:id="-1"><w:p><w:r><w:separator/></w:r></w:p></w:endnote><w:endnote w:type="continuationSeparator" w:id="0"><w:p><w:r><w:continuationSeparator/></w:r></w:p></w:endnote>`
  for (let i = 0; i < endnotes.length; i++) {
    const { eid, n } = endnotes[i]
    enXml += `<w:endnote w:id="${eid}">${noteBody(n, 'endnote')}</w:endnote>`
  }
  enXml += '</w:endnotes>'
  refs.setPart('document')
  const stylesXml = wordStyles(meta, { NS, mf, modeOf, sysKey, tables: lookStyles(doc), toc: refs.blocks.styles() })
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
    hints,
    titles: titles.titles,
    dividers: rules.dividers,
    ornaments: ownIn(doc)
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
