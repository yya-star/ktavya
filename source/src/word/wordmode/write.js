// @ts-check
// שמירה נאמנה ל־docx (writeWordDocx)
import { elementAt, elementText, withoutElement } from '../../io/docx/xmltext.js'
import { lastSection } from './sections.js'
import { keepUnseen, patchParagraph } from './paragraphPatch.js'
import { keepSpans } from './fieldSpans.js'
import { MovedText } from './moved.js'
import { joinParts, partedParagraphs, partedTargets, withParts } from './partedPatch.js'
import { patchContent, paragraphGroups, closeFields } from './contentPatch.js'
import { noteAsParagraph, patchNote, paraMark } from './notePatch.js'
import { styleSize } from './styles.js'
import { kindStyles, patchKindStyles } from './notekinds.js'
import { frameXml } from '../../io/export/docxframe.js'
import { writePageSize } from './pageSize.js'
import { groupSections, keepHeads, lastOwn, ownSection, sectionLast } from './sectionPatch.js'
import { patchDecor } from './decorPatch.js'
import { NoteMover } from './noteMove.js'
import { unseenInNote } from './noteLook.js'
import { unseenLang } from './runLang.js'
import { patchNoteSettings } from './noteSettings.js'
import { markXml, referenceXml } from '../../io/docx/notemark.js'
import { patchHeads } from './headPatch.js'
import { CommentPatch } from './commentPatch.js'
import { TrackPatch, patchTrackSetting } from './trackPatch.js'
import { blockChange } from '../../editor/track/marks.js'
import { startChanges, trackObjectRun, trackRuns } from '../../io/export/docxtrack.js'
import { patchLayoutRecord } from './layoutPart.js'
import { patchProps } from './corePatch.js'
import { writeAround } from './around.js'
import { writeTable } from '../../io/export/docxtable.js'
import { tableFormats } from './tableFormat.js'
import { placeDrawing } from './drawingPlace.js'
import { documentPictures } from './pictures.js'
import { patchPicture, patchPictureParagraph, pictureSource } from './pictureKeep.js'
import { prepareImages } from '../../io/export/pictureraster.js'
import { writeObject } from '../wordobjects.js'
import { objectPlacer } from './objectPlace.js'
import { fxRunProps, RPR_KEYS } from '../../doc/runfx.js'
import { capXml } from '../../io/docx/dropcap.js'
import { widowXml, lineMinAttr, afterIndXml, outlineXml } from '../../io/export/docxpara.js'
import { zipSync, strToU8 } from 'fflate'
import { Fragment } from 'prosemirror-model'
import { zipParts } from '../../io/docx.js'
import { offThread } from '../../io/offthread.js'
import { packageNow } from '../../io/fileops/slices.js'
import { pausable } from '../../io/export/pausable.js'
import { freeIds } from './ids.js'
import { measurePt } from '../../io/export/textwidth.js'
import { dividerWriter } from '../../io/export/docxdivider.js'
import { columnRoom } from '../../io/export/docxsection.js'
import { wordRuns } from '../../io/export/docxRuns.js'
import { nodeSig, noteSig, attrSig, changeSig } from '../wordimport.js'
import { X as escX } from '../../io/export/xmlesc.js'
import { runsOf } from '../../io/export/runtext.js'
import { wordRefs } from '../../io/export/docxrefs.js'
import { tocAnchors } from './tocRows.js'
import { citeField, seqField, xeField } from '../../io/export/docxfields.js'
import { patchDocLook, refAttrs, themeRef } from './docLook.js'
import { addSettings, finishParts, renumberNotes } from './parts.js'

// ---------- שמירה ל־‎.docx ----------
export const X = escX // עותק אחד שמסנן גם תווי בקרה (io/export/xmlesc.js)
import { wordColor, writeHighlight } from '../../io/highlight.js'
import { b64ToBytes } from '../../io/disk.js'

// האלמנט pPr בתחילת פסקה שמורה (עם קינון נכון: pPrChange מכיל pPr פנימי)
function leadingPPr(pxml) {
  const m = /^<w:p\b[^>]*>/.exec(pxml)
  if (!m) return ''
  let i = m[0].length
  while (/\s/.test(pxml[i])) i++
  return /^<w:pPr(?=[\s/>])/.test(pxml.slice(i, i + 7)) ? elementText(pxml.slice(i), 'w:pPr') : ''
}

/** איפה נגמרים המאפיינים של הפסקה, או 0 @param {string} xml */
const headEnd = xml => {
  const ppr = leadingPPr(xml)
  return ppr ? xml.indexOf(ppr) + ppr.length : 0
}

const SECTION = 'w:sectPr'
/** מאפיינים של פסקה, לפסקה חדשה שנפתחה אחריה: בלי מה ששייך רק לה (סוף מקטע, שינוי במעקב) @param {string} ppr */
const carriedPPr = ppr =>
  withoutElement(ppr.replace(/<w:pPrChange\b[\s\S]*<\/w:pPrChange>/, ''), SECTION).replace(
    /<w:(ins|del|moveFrom|moveTo)\b(?:[^>]*\/>|[\s\S]*?<\/w:\1>)/g,
    ''
  )

/** quick – קובץ שלא נשמר ורק נקרא מיד (ui/wordpages): בלי דחיסה. pause – שמירה בזמן ההקלדה (fileops/slices.js): היא נעצרת
 * בין חלק לחלק, וההגדרות וקובץ המקור הם של רגע ההתחלה
 * @param {any} doc @param {any} meta @param {any} P
 * @param {{ quick?: boolean, pause?: (now?: boolean) => Promise<unknown> | null }} [options] */
export async function writeWordDocx(doc, meta, P, { quick = false, pause } = {}) {
  const rest = pausable(pause)
  if (pause) {
    meta = structuredClone(meta)
    P = packageNow(P)
  }
  await prepareImages(doc)
  await rest(true)
  const src = b64ToBytes(P.b64)
  await rest(true)
  const read = zipParts(src.buffer)
  /** @type {Record<string, Uint8Array>} */
  const files = {}
  for (const name of read.names())
    if (!name.endsWith('/')) files[name] = /** @type {Uint8Array} */ (await read(name, true))
  const dec = new TextDecoder()
  /** המסמך עצמו נקרא כמה פעמים, והפענוח שלו ארוך @type {WeakMap<Uint8Array, string>} */
  const decoded = new WeakMap()
  const text = name => {
    const bytes = files[name]
    if (!bytes) return null
    if (!decoded.has(bytes)) decoded.set(bytes, dec.decode(bytes))
    return decoded.get(bytes)
  }
  const look = patchDocLook({ files, text, meta }),
    docXml = text('word/document.xml')
  const documentElement = /<w:document\b[^>]*>/.exec(docXml)?.[0]
  const bodyOpen = /<w:body\b[^>]*>/.exec(docXml)
  const head = docXml.slice(0, bodyOpen.index + bodyOpen[0].length)
  const bodyEnd = docXml.lastIndexOf('</w:body>')
  let sect = ''
  const sIdx = lastSection(docXml, bodyEnd),
    sEnd = sIdx < 0 ? 0 : elementAt(docXml, SECTION, sIdx)?.end
  if (sEnd && /^\s*$/.test(docXml.slice(sEnd, bodyEnd))) sect = docXml.slice(sIdx, sEnd)
  sect = lastOwn(sect, meta)
  const tail = docXml.slice(bodyEnd)
  const styles = meta.styles
  const report = { kept: 0, rewritten: 0, newNotes: 0, images: 0 }
  await rest(true)
  const { freeRel, freeDrawing, freeDrawings } = freeIds(files, text)
  await rest(true)
  const lastBookmark = [...docXml.matchAll(/<w:bookmarkStart\b[^>]*\bw:id="(\d+)"/g)].reduce(
      (n, m) => Math.max(n, +m[1]),
      0
    ),
    refs = wordRefs(doc, meta, { firstId: lastBookmark + 1, native: true, named: tocAnchors(doc, P) })
  await rest(true)

  // במסמך שנפתח בגרסה שלא קראה את השינויים במעקב הם נשארים כמו שהם בקובץ
  const track = meta.word.tracked ? new TrackPatch(documentElement, docXml) : null
  startChanges()

  const comments = await new CommentPatch(doc, meta, P, { files, text, root: documentElement, read }).ready()

  // הערות שוליים וסיום: חלקים קיימים, מזהה פנוי הבא
  const noteParts = {}
  for (const kind of ['footnote', 'endnote']) {
    const x = text(`word/${kind}s.xml`)
    const items = new Map()
    let max = 0,
      headX = null,
      tailX = null
    if (x) {
      const first = x.search(new RegExp(`<w:${kind}\\b`))
      const close = x.lastIndexOf(`</w:${kind}s>`)
      headX = first >= 0 ? x.slice(0, first) : x.slice(0, close)
      tailX = x.slice(close)
      const re = new RegExp(`<w:${kind}\\b[^>]*?(?:/>|>[\\s\\S]*?</w:${kind}>)`, 'g')
      for (const m of x.matchAll(re)) {
        const id = /\bw:id="(-?\d+)"/.exec(m[0])?.[1]
        if (id != null) {
          items.set(id, m[0])
          max = Math.max(max, +id)
        }
      }
    }
    noteParts[kind] = { items, next: max + 1, added: [], headX, tailX }
  }

  const mover = new NoteMover({ files, text, pkg: P, noteParts })
  await rest(true)

  const notesRoot = x => /<w:(?:foot|end)notes\b[^>]*>/.exec(x || '')?.[0]
  const base = styles.para[meta.settings.defaultStyle] || styles.para.body,
    rules = dividerWriter({
      ...{ font: base.font, size: base.size, measure: measurePt, drawingId: freeDrawings },
      textRun: wordRuns(meta, f => f).textRun
    })
  const sysKind = sid => (meta.systems.find(s => s.id === sid)?.role === 'end' ? 'endnote' : 'footnote')
  // הגודל של הטקסט שנכתב עכשיו, לפי הסגנון של הפסקה או של ההערה: הקטנה והגדלה באחוזים נכתבות ב־Word כגודל
  let plainSize = base.size || 12
  const stylesXml = text('word/styles.xml')
  /** @param {import('prosemirror-model').Node} n */
  function plainSizeOf(n) {
    if (n.type.name !== 'note') return (styles.para[n.attrs.style] || base).size || 12
    const own = sysKind(n.attrs.sys) === 'endnote' ? P.endText : kindStyles(meta, n.attrs.sys, P).text
    return styleSize(stylesXml, own) || 10
  }
  /** @template T @param {import('prosemirror-model').Node} n @param {() => T} write @returns {T} */
  function sized(n, write) {
    const outer = plainSize
    plainSize = plainSizeOf(n)
    const made = write()
    plainSize = outer
    return made
  }
  function rPr(marks, txt) {
    /** @type {Record<string, string>} */
    const r = {}
    const scale = marks.find(m => m.type.name === 'scale')
    if (scale) {
      const own = marks.find(m => m.type.name === 'size')?.attrs.pt,
        named = styles.wchars?.[marks.find(m => m.type.name === 'wchar')?.attrs.id]?.size
      marks = [
        ...marks.filter(m => m.type.name !== 'size'),
        scale.type.schema.marks.size.create({ pt: ((own || named || plainSize) * scale.attrs.pct) / 100 })
      ]
    }
    for (const m of marks) {
      const t = m.type.name
      if (t === 'wchar') {
        const w = styles.wchars?.[m.attrs.id]?.word
        if (w) r.rStyle = `<w:rStyle w:val="${X(w)}"/>`
      } else if (t === 'font' && look.follows(m))
        r.rFonts =
          ['asciiTheme', 'hAnsiTheme', 'cstheme'].reduce((x, a) => `${x} w:${a}="${X(themeRef(m))}"`, '<w:rFonts') +
          '/>'
      else if (t === 'font')
        r.rFonts = `<w:rFonts w:ascii="${X(m.attrs.family)}" w:hAnsi="${X(m.attrs.family)}" w:cs="${X(m.attrs.family)}"/>`
      else if (t === 'bold' || t === 'dibur') r.b = '<w:b/><w:bCs/>'
      else if (t === 'italic') r.i = '<w:i/><w:iCs/>'
      else if (t === 'color') {
        const color = wordColor(m.attrs.color)
        if (color) r.color = `<w:color w:val="${color}"${look.follows(m) ? refAttrs(m.attrs.ref) : ''}/>`
      } else if (t === 'size')
        r.sz = `<w:sz w:val="${Math.round(m.attrs.pt * 2)}"/><w:szCs w:val="${Math.round(m.attrs.pt * 2)}"/>`
      else if (t === 'highlight') writeHighlight(r, m.attrs.color)
      else if (t === 'sup') r.vertAlign = '<w:vertAlign w:val="superscript"/>'
      else if (t === 'sub') r.vertAlign = '<w:vertAlign w:val="subscript"/>'
    }
    fxRunProps(marks, r)
    if (/[֐-׿]/.test(txt) || !/[A-Za-z]/.test(txt)) r.rtl = '<w:rtl/>'
    const s = RPR_KEYS.map(k => r[k] || '').join('')
    return s ? `<w:rPr>${s}</w:rPr>` : ''
  }
  const textRuns = (t, marks) => runsOf(t, part => rPr(marks, part))
  // קישור לכתובת → w:hyperlink עם קשר חיצוני (קישור פנימי נשמר כטקסט במצב Word)
  function linkWrap(c, xml) {
    const m = c.marks.find(k => k.type.name === 'link')
    if (!m || !m.attrs.href) return xml
    const rid = freeRel('rIdKtLink')
    rels.push(
      `<Relationship Id="${rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="${X(m.attrs.href)}" TargetMode="External"/>`
    )
    return `<w:hyperlink xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:id="${rid}" w:history="1">${xml}</w:hyperlink>`
  }
  /** signed – עם השינויים במעקב; בלעדיהם הם נכתבים אחר כך (trackPatch.js) */
  const runs = (/** @type {any} */ node, signed = false) => sized(node, () => runsOfNode(node, signed))
  function runsOfNode(node, signed) {
    let s = ''
    const own = (c, xml) => (signed ? trackRuns(c, xml) : xml)
    const caption = refs.captionParts(node.attrs.id)
    node.forEach(c => {
      if (c.isText) s += linkWrap(c, own(c, textRuns(c.text, c.marks)))
      else if (c.type.name === 'hard_break') s += own(c, `<w:r><w:br${c.attrs.col ? ' w:type="column"' : ''}/></w:r>`)
      else if (c.type.name === 'xref')
        s += own(
          c,
          refs.xref(c, t => textRuns(t, c.marks))
        )
      else if (c.type.name === 'seq')
        s = caption.number(
          s +
            own(
              c,
              seqField(c.attrs, t => textRuns(t, c.marks))
            )
        )
      else if (c.type.name === 'cite')
        s += own(
          c,
          citeField(c.attrs, t => textRuns(t, c.marks))
        )
      else if (c.type.name === 'index_entry') s += own(c, inOneRun(xeField(c.attrs)))
      else if (c.type.name === 'word_object') {
        const raw = P.objects?.[c.attrs.key]
        if (!raw) throw new Error('חסר האובייקט המקורי של Word. השמירה נעצרה כדי לשמור על תוכן הקובץ הקיים.')
        const xml = placeObject(
          c.attrs.key,
          placeDrawing(writeObject(raw, c, P.boxTexts?.[c.attrs.key], documentElement), c.attrs.place)
        )
        s +=
          track && isRow(c)
            ? track.row(xml, c)
            : signed && /^<(?:w:r|m:oMath(?:Para)?)[ >]/.test(xml)
              ? trackObjectRun(c, xml)
              : xml
      } else if (c.type.name === 'inline_image') {
        report.images++
        s += own(c, placeDrawing(patchedPicture(c, n => images.inline(n))?.run || images.inline(c), c.attrs.place))
      } else if (c.type.name === 'note') s += own(c, noteRun(c))
    })
    return caption.end(s)
  }
  /** השדה כולו בריצה אחת, כדי שאפשר יהיה לזהות אותו אחר כך בפסקה כפריט אחד @param {string} field */
  const inOneRun = field => field.replaceAll('</w:r><w:r>', '')
  function noteRun(n) {
    const o = P.notes?.[n.attrs.id]
    if (o && o[0] === noteSig(n)) return o[1]
    const { mark } = n.attrs,
      kind = sysKind(n.attrs.sys),
      part = noteParts[kind],
      own = kindStyles(meta, n.attrs.sys, P)
    const id = part.next++
    const moved = o && mover.take(o, kind)
    // רק הסוג של ההערה השתנה: היא עוברת בשלמותה, גם מה שהעורך לא מציג בה
    if (moved && o[0] === noteSig(n.type.create({ ...n.attrs, sys: o[3] || n.attrs.sys }, n.content, n.marks))) {
      const numbered = xml => xml.replace(/\bw:id="-?\d+"/, `w:id="${id}"`)
      part.added.push(numbered(moved.note))
      report.newNotes++
      return numbered(moved.run)
    }
    // הערה שהייתה בקובץ: בסגנון ובמאפיינים שלה
    const kept =
      o &&
      patchNote({
        node: n,
        kind,
        id,
        record: moved ? [o[0], moved.run, o[2]] : o,
        source: moved ? moved.note : null,
        items: part.items,
        roots: [documentElement, moved ? moved.root : notesRoot(part.headX)],
        render: k => noteRuns(k, paraMark()),
        seenShade: P.runShade,
        hidden: [...unseenInNote(P), ...unseenLang(P)],
        // הערה שעברה לסוג אחר מקבלת את הסגנונות שלו
        track,
        restyle: !moved && o[3] && o[3] !== n.attrs.sys ? own : null
      })
    report.newNotes++
    if (kept?.note) {
      part.added.push(kept.note)
      return kept.ref
    }
    const ref = kind === 'endnote' ? P.endRef : own.mark,
      txtStyle = kind === 'endnote' ? P.endText : own.text
    const refPr = `<w:rPr>${ref ? `<w:rStyle w:val="${X(ref)}"/>` : '<w:vertAlign w:val="superscript"/>'}<w:rtl/></w:rPr>`
    const pp = kept?.pPr || `<w:pPr>${txtStyle ? `<w:pStyle w:val="${X(txtStyle)}"/>` : ''}<w:bidi/></w:pPr>`
    const head =
      kept?.head ||
      `<w:r>${kept?.refPr || refPr}${mark ? markXml(mark) : `<w:${kind}Ref/>`}</w:r><w:r><w:t xml:space="preserve"> </w:t></w:r>`
    const paras = [[]]
    n.forEach(k => (k.type.name === 'hard_break' ? paras.push([]) : paras.at(-1).push(k)))
    const body = paras
      .map((ks, i) => `<w:p>${pp}${i === 0 ? head : ''}${ks.map(signedPart).join('')}</w:p>`)
      .map((p, i) => (track ? track.noteLine(p, n, i, documentElement) : p))
      .join('')
    part.added.push(`<w:${kind} w:id="${id}">${body}</w:${kind}>`)
    return kept?.ref || `<w:r>${refPr}${referenceXml(kind, id, mark)}</w:r>`
  }
  /** מה שבהערה אינו טקסט: הפניה, ערך למפתח, נוסחה. תמונה וקישור צריכים קשר בחלק של ההערות @param {any} c */
  function noteAtom(c) {
    const shown = t => textRuns(t, c.marks)
    switch (c.type.name) {
      case 'xref':
        return refs.xref(c, shown)
      case 'seq':
        return seqField(c.attrs, shown)
      case 'cite':
        return citeField(c.attrs, shown)
      case 'index_entry':
        return inOneRun(xeField(c.attrs))
      case 'word_object':
        return (c.attrs.math && P.objects?.[c.attrs.key]) || ''
      default:
        return ''
    }
  }
  const signedPart = k => {
    const xml = k.isText ? textRuns(k.text, k.marks) : noteAtom(k)
    return track && xml ? (k.type.name === 'word_object' ? trackObjectRun : trackRuns)(k, xml) : xml
  }
  // תוכן שנכתב מחדש בתוך הערה; br – מה שנכתב במקום מעבר שורה
  const noteRuns = (/** @type {any} */ node, /** @type {string} */ br) => sized(node, () => runsOfNote(node, br))
  function runsOfNote(node, br) {
    let s = ''
    node.forEach(c => {
      if (c.isText) s += textRuns(c.text, c.marks)
      else s += c.type.name === 'hard_break' ? br : noteAtom(c)
    })
    return s
  }
  const pageW = meta.layout.page
  /** @param {import('prosemirror-model').Node} n @param {boolean} [rtl] הכיוון ב־Word */
  function pPr(n, rtl = n.attrs.dir !== 'ltr') {
    const a = n.attrs,
      r = []
    const st = a.style ? styles.para[a.style] : null
    if (st?.word) r.push(`<w:pStyle w:val="${X(st.word)}"/>`)
    if (a.keepNext) r.push('<w:keepNext/>')
    if (a.keepTogether) r.push('<w:keepLines/>')
    if (a.breakBefore === 'page') r.push('<w:pageBreakBefore/>')
    r.push(capXml(a.cap))
    r.push(widowXml(a))
    if (a.wnum) {
      const [id, l] = a.wnum === '0' ? ['0', '0'] : a.wnum.split(':')
      r.push(`<w:numPr><w:ilvl w:val="${+l || 0}"/><w:numId w:val="${X(id)}"/></w:numPr>`)
    }
    if (a.noLineNum) r.push('<w:suppressLineNumbers/>')
    r.push(frameXml(a, null))
    if (rtl || a.dir === 'ltr') r.push(rtl ? '<w:bidi/>' : '<w:bidi w:val="0"/>')
    const sp = []
    if (a.spaceBefore != null) sp.push(`w:before="${Math.round(a.spaceBefore * 20)}"`)
    if (a.spaceAfter != null) sp.push(`w:after="${Math.round(a.spaceAfter * 20)}"`)
    if (a.lineExact) sp.push(`w:line="${Math.round(a.lineExact * 20)}" w:lineRule="exact"`)
    else if (a.lineMin) sp.push(lineMinAttr(a))
    else if (a.lineHeight) sp.push(`w:line="${Math.round(a.lineHeight * 240)}" w:lineRule="auto"`)
    if (sp.length) r.push(`<w:spacing ${sp.join(' ')}/>`)
    const size = a.size || st?.size || 11
    const tw = em => Math.round(em * size * 20)
    if (a.indent != null || a.indentEnd != null || a.firstIndent != null)
      r.push(
        `<w:ind${a.indent != null ? ` w:start="${tw(a.indent)}"` : ''}${a.indentEnd != null ? ` w:end="${tw(a.indentEnd)}"` : ''}${a.firstIndent > 0 ? ` w:firstLine="${tw(a.firstIndent)}"` : a.firstIndent < 0 ? ` w:hanging="${tw(-a.firstIndent)}"` : a.firstIndent === 0 ? ' w:firstLine="0"' : ''}/>`
      )
    r.push(afterIndXml(a))
    if (a.align) {
      const v =
        a.align === 'justify'
          ? 'both'
          : a.align === 'center'
            ? 'center'
            : (a.align === 'right') === rtl
              ? 'left'
              : 'right'
      r.push(`<w:jc w:val="${v}"/>`)
    }
    r.push(outlineXml(a))
    return `<w:pPr>${r.join('')}</w:pPr>`
  }
  // החתימה של כל פסקה נשמרת אצלה, ולכן מה שבהמשך מוצא אותה מוכנה
  if (pause)
    for (const n of doc.children) {
      if (n.isTextblock) nodeSig(n)
      const wait = rest()
      if (wait) await wait
    }
  const parted = partedParagraphs(doc, P.parted)
  // סוף מקטע שנקבע באמצע פסקה כזו: כל חלק נכתב לבדו
  for (const [n, paragraph] of parted)
    if (paragraph?.nodes.slice(0, -1).some(part => part.attrs.sect != null))
      paragraph.nodes.forEach(x => parted.delete(x))
  const orig = withParts(P, parted)
  // פסקאות שנכתבות יחד עם הראשונה בקבוצה; apart – כשאי אפשר היה, וכל אחת נכתבת לבדה
  const groups = paragraphGroups(doc, orig),
    inGroup = new Set([...groups.values()].flatMap(g => g.nodes.slice(1))),
    apart = new Set(),
    /** @type {Map<import('prosemirror-model').Node, string>} */
    later = new Map()
  /** ההערות שהיו בקובץ ואינן במסמך: הטקסט שלהן יכול להיות עכשיו בגוף, בסוגריים */
  function goneNotes() {
    const here = new Set()
    doc.descendants(n => void (n.type.name === 'note' && here.add(n.attrs.id)))
    return Object.entries(P.notes || {}).flatMap(([id, o]) => {
      const [, kind, at] = (!here.has(id) && /<w:(footnote|endnote)Reference\b[^>]*\bw:id="(-?\d+)"/.exec(o[1])) || []
      if (!kind) return []
      const part = noteParts[kind],
        record = noteAsParagraph(part.items.get(at), o[4]?.plain || o[2], [documentElement, notesRoot(part.headX)])
      return record ? [record] : []
    })
  }
  const moved = new MovedText({
    doc,
    orig,
    groups,
    root: documentElement,
    notes: goneNotes,
    same: (n, o) => o[0] === nodeSig(n),
    patch: (o, n, only) =>
      patchContent([o], [n], documentElement, { runs: k => runs(k) }, P.runShade, unseenLang(P), !!track, only)?.[0] ??
      null
  })
  const writing = { runs: k => runs(k), moved: k => moved.text(k) }
  // שורות טבלה ששמורות כאובייקטים: רצף שורות הוא טבלה אחת, וטקסט שנכתב ביניהן נכנס לפסקה משלו
  const isRow = c => c.type.name === 'word_object' && !!c.attrs.grid
  function aroundTables(n) {
    let xml = '',
      group = []
    const flush = () => {
      if (!group.length) return
      const part = n.copy(Fragment.from(group))
      const table = group[0].attrs.grid?.table
      if (!table) xml += para(part)
      else {
        const head = P.objects?.[table]
        if (head == null) throw new Error('חסרה הטבלה המקורית של Word. השמירה נעצרה כדי לשמור על תוכן הקובץ הקיים.')
        xml += '<w:tbl>' + head + runs(part) + '</w:tbl>'
      }
      group = []
    }
    n.forEach(c => {
      if (group.length && group[0].attrs.grid?.table !== c.attrs.grid?.table) flush()
      group.push(c)
    })
    flush()
    return xml
  }
  // יעד של הפניה: הסימנייה בתוך הפסקה, גם כשהפסקה עצמה נשמרת כמו במקור
  function asTarget(xml, n) {
    if (/<w:p[ >]/.test(xml.slice(1)) || !xml.endsWith('</w:p>')) {
      const [open, close] = refs.around(n.attrs.id)
      return open + xml + close
    }
    return refs.wrapPara(xml, n.attrs.id, headEnd(xml))
  }
  /** הפסקה שאחרי כל אות פותחת */
  const capOwners = new Map()
  doc.children.forEach(
    (/** @type {any} */ n, /** @type {number} */ i) => n.attrs.cap && capOwners.set(n, doc.children[i + 1])
  )
  /** הפסקה האחרונה שנכתבה, כי פסקה חדשה ממשיכה אותה @type {{ node: import('prosemirror-model').Node, xml: string } | null} */
  let before = null
  const wrote = (/** @type {import('prosemirror-model').Node} */ node, /** @type {string} */ xml) => {
    before = { node, xml }
    return xml
  }
  /** המאפיינים של פסקה חדשה: כמו ב־Word, מה שהיה בפסקה שלפניה, גם מה שהעורך אינו מחזיק (הכיוון של הקובץ, הגודל של סוף
   * הפסקה). כשהעיצוב שונה נכתב מה שבעורך, ופסקה בלי עברית אינה נעשית מימין לשמאל ליד פסקאות שאינן כאלה
   * @param {import('prosemirror-model').Node} n */
  function newPPr(n) {
    // אות פותחת היא חלק מהפסקה שאחריה, ומקבלת את הכיוון שלה
    const own = n.attrs.cap && P.orig?.[capOwners.get(n)?.attrs.id]
    if (own) return pPr(n, rtlInWord(n, own[3]))
    const last = before && leadingPPr(before.xml)
    if (!before || last == null) return pPr(n)
    if (attrSig(before.node) === attrSig(n)) return carriedPPr(last)
    return pPr(n, n.attrs.dir !== 'ltr' && (/<w:bidi\b/.test(last) || /[\u0590-\u05ff]/.test(n.textContent)))
  }
  function para(n) {
    if (n.children.some(isRow)) {
      const bare = n.attrs.sect == null ? n : n.type.create({ ...n.attrs, sect: null }, n.content, n.marks)
      return ownSection(aroundTables(bare), n, meta)
    }
    if (inGroup.has(n) && !apart.has(n)) return later.get(n) || ''
    const o = orig[n.attrs.id]
    if (o && o[0] === nodeSig(n) && (o[5] || '') === changeSig(n)) {
      report.kept++
      return wrote(n, ownSection(asTarget(o[1], n), n, meta))
    }
    const group = groups.get(n) || { records: [o], nodes: [n], near: 1 }
    const found = o ? null : moved.text(n)
    const parts = o
      ? patchContent(group.records, group.nodes, documentElement, writing, P.runShade, unseenLang(P), !!track)
      : found && [found]
    if (!parts) for (const other of group.nodes) if (other !== n) apart.add(other)
    const xml = (parts ? group.nodes : [n]).map((node, i) => {
      const made = signedPara(node, parts?.[i], content => editedPara(node, i ? null : o, group.records, content))
      return wrote(node, asTarget(comments.place(made, node, headEnd(made)), node))
    })
    const nodes = parts ? group.nodes : [n]
    const whole = nodes.some(node => node.attrs.sect != null)
      ? groupSections(xml, nodes, { orig }, meta)
      : xml.length > 1 || group.records.length > 1
        ? keepSection(xml, group.records)
        : xml
    // מה שאחרי מעבר עמוד שנכנס באמצע הפסקה נכתב במקומו, אחרי המעבר
    const size = parts ? group.near : 1
    nodes.slice(size).forEach((node, i) => later.set(node, whole[size + i]))
    return whole.slice(0, size).join('')
  }
  /** הפסקה עם השינויים במעקב שבמסמך. תוכן שנכתב כולו מחדש נכתב כבר איתם */
  function signedPara(n, content, make) {
    if (!track) return make(content)
    const done = content == null ? null : track.paragraph(make(content), n)
    return done ?? track.ending(make(runs(n, true)), n)
  }
  /** פסקה שאין לה כיוון בקובץ היא ב־Word משמאל לימין, גם כשהעורך מציג אותה לפי האותיות. כיוון שהמשתמש בחר קובע */
  const rtlInWord = (/** @type {any} */ n, /** @type {any} */ snapshot) =>
    n.attrs.dir !== 'ltr' && (snapshot?.rtl !== false || (snapshot.attrs.dir ?? null) !== n.attrs.dir)
  function editedPara(n, o, records, content) {
    report.rewritten++
    const like = records.find(r => r && r[2] === attrSig(n))
    const ppr = like ? leadingPPr(like[1]) : o ? pPr(n, rtlInWord(n, o[3])) : newPPr(n)
    if (!like && o?.[3]) {
      const updated = patchParagraph(n, o, documentElement, ppr, node => content ?? runs(node))
      if (updated) return updated
    }
    const own = like || !o ? ppr : keepUnseen(ppr, leadingPPr(o[1]), documentElement)
    return `<w:p>${own}${content ?? runs(n)}</w:p>`
  }
  /** @param {string[]} xml @param {any[]} records */
  function keepSection(xml, records) {
    const section = records
      .map(r => elementText(leadingPPr(r[1]), SECTION))
      .filter(Boolean)
      .at(-1)
    return section ? sectionLast(xml, section) : xml
  }
  const rels = []
  const media = []
  const placeObject = objectPlacer({ doc, pkg: P, files, documentElement, text, freeRel, freeDrawing, rels, noteParts })
  const formats = tableFormats(P.tables),
    looks = text('word/styles.xml') ? new Set() : null // סגנונות הטבלה שצריכים הגדרה בקובץ
  const images = documentPictures(pageW, { files, text, freeRel, freeDrawing, media, rels })
  /** @param {any} n @param {(node: any) => string} write */
  const patchedPicture = (n, write) => patchPicture(n, pictureSource(n, P), write, documentElement, freeDrawing)
  function image(n) {
    const original = orig[n.attrs.id]
    const { place } = n.attrs,
      plain = place ? n.type.create({ ...n.attrs, place: null }) : n
    if (original && original[0] === nodeSig(plain)) {
      report.kept++
      const xml = placeDrawing(original[1], place)
      return track && (original[5] || '') !== changeSig(n) ? track.block(xml, n) : xml
    }
    report.images++
    const patched = patchedPicture(n, k => images.image(k)),
      made = images.image(n),
      xml = patched && patchPictureParagraph(original?.[1] || made, patched, documentElement)
    return signedBlock(n, placeDrawing(xml || made, place))
  }
  /** תמונה, מעבר או קו שנוספו או נמחקו */
  const signedBlock = (n, xml) => (track && n.attrs.tc ? track.block(xml, n) : xml)
  const block = n => (n.isTextblock || parted.has(n) ? blockXml(n) : ownSection(blockXml(n), n, meta))
  function blockXml(n) {
    if (parted.has(n)) {
      report.kept++
      const paragraph = parted.get(n)
      if (!paragraph) return ''
      return ownSection(partedTargets(paragraph, headEnd(paragraph.xml), refs.around), paragraph.nodes.at(-1), meta)
    }
    const t = n.type.name
    if (t === 'paragraph' || t === 'heading') return para(n)
    if (t === 'table') return writeTable(n, block, look.table(formats(n)), false, looks)
    if (t === 'image') return image(n)
    if (t === 'page_break' && orig[n.attrs.id]?.[0] === nodeSig(n)) {
      const was = orig[n.attrs.id]
      report.kept++
      return track && (was[5] || '') !== changeSig(n) ? track.block(was[1], n) : was[1]
    }
    if (t === 'page_break') return signedBlock(n, '<w:p><w:r><w:br w:type="page"/></w:r></w:p>')
    if (t === 'column_break') return signedBlock(n, '<w:p><w:r><w:br w:type="column"/></w:r></w:p>')
    // נכנסים להעתקה מחיבור רושם; נכתבים כשדות אמיתיים. הם אינם נושאים שינוי ב־Word, ומה שנמחק יורד
    if (['toc', 'index_block', 'bib_block'].includes(t) && blockChange(n, 'del')) return ''
    if (t === 'toc') return refs.blocks.toc(n, t => textRuns(t, []))
    if (t === 'index_block') return refs.blocks.index(n, t => textRuns(t, []))
    if (t === 'bib_block') return refs.blocks.bibliography(n, t => textRuns(t, []))
    if (t === 'divider') return signedBlock(n, rules.divider(n, columnRoom({}, meta.layout.page)))
    let s = ''
    n.forEach(c => {
      if (c.isBlock)
        s +=
          c.type.name === 'list_item'
            ? (() => {
                let x = ''
                c.forEach(k => {
                  x += block(k)
                })
                return x
              })()
            : block(c)
    })
    return s
  }
  const blocks = []
  for (const n of doc.children) {
    blocks.push(block(n))
    const wait = rest()
    if (wait) await wait
  }
  await rest(true)
  // Enter בסוף פסקה שמסיימת מקטע: הפסקאות החדשות שייכות עוד למקטע הזה, וסופו עובר לאחרונה שבהן
  const fromFile = new Set(Object.values(P.parted || {}).flatMap(part => part.ids))
  const isNew = (/** @type {number} */ i) => {
    const n = doc.children[i]
    // שורות של טבלה ששמורה כאובייקט באות מהקובץ
    if (!n?.isTextblock || n.children.some(isRow)) return false
    return !orig[n.attrs.id] && !fromFile.has(n.attrs.id) && !inGroup.has(n)
  }
  for (let i = 0; i < blocks.length - 1; i++) {
    const plain = doc.children[i].attrs.sect == null && doc.children[i + 1].attrs.sect == null,
      moves = plain && isNew(i + 1) && !isNew(i),
      section = moves && elementText(leadingPPr(blocks[i]), SECTION)
    if (!section) continue
    let last = i + 1
    while (isNew(last + 1) && doc.children[last + 1].attrs.sect == null) last++
    blocks.splice(i, last - i + 1, ...sectionLast(blocks.slice(i, last + 1), section))
  }
  // פסקה שחולקה לחלקים ונערכה: סוף המקטע שהיה בה עובר לחלק האחרון שנשאר
  for (const part of Object.values(P.parted || {})) {
    const section = elementText(leadingPPr(part.xml), SECTION),
      last = section ? doc.children.findLastIndex(n => part.ids.includes(n.attrs.id)) : -1
    if (last >= 0 && doc.children.some(n => n.attrs.sect != null && part.ids.includes(n.attrs.id))) continue
    if (last >= 0 && !parted.has(doc.children[last]) && !elementText(leadingPPr(blocks[last]), SECTION))
      blocks[last] = sectionLast([blocks[last]], section)[0]
  }
  joinParts(blocks, doc.children, P, parted, documentElement)
  keepSpans(blocks, doc.children, orig, documentElement)
  /** הבלוק נשאר כמו שנקרא @param {any} n @returns {boolean} */
  const untouched = n => {
    if (parted.has(n)) return true
    if (!n.isTextblock && !n.isLeaf) return n.children.every(untouched)
    const o = orig[n.attrs.id]
    return o?.[0] === nodeSig(n) && (o[5] || '') === changeSig(n)
  }
  const wrapped = writeAround(blocks, doc.children, P.around, untouched).join('')
  await rest(true)
  const closed = moved.finish(closeFields(wrapped))
  await rest(true)
  const body = renumberNotes(closed, noteParts)
  await rest(true)
  const written = keepHeads(body + writePageSize(sect, meta), { doc, pkg: P, meta, docXml })
  await rest(true)
  files['word/document.xml'] = strToU8(head + written + tail)
  await rest(true)
  finishParts({ files, text, body, noteParts, rels, media, meta, styles, looks })
  mover.finish()
  await rest(true)
  comments.finish()
  patchKindStyles({ files, text, meta, pkg: P })
  // לפני סימן המים, שנכתב בתוך הכותרות
  patchHeads({ files, text, meta, pkg: P })
  patchDecor({ files, text, meta })
  patchNoteSettings({ files, text, meta })
  patchProps({ files, text, meta })
  patchLayoutRecord({ files, text, meta })
  look.finish()
  const tracking = meta.settings.track === true
  if (track && tracking) addSettings({ files, text })
  const settings = text('word/settings.xml')
  if (track && settings) files['word/settings.xml'] = strToU8(patchTrackSetting(settings, tracking))
  return { bytes: pause ? await offThread('zip', files, 6) : zipSync(files, { level: quick ? 0 : 6 }), report }
}
