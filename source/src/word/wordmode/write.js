// @ts-check
// שמירה נאמנה ל־docx (writeWordDocx)
import { writeObject } from '../wordobjects.js'
import { fxRunProps, RPR_KEYS } from '../../doc/runfx.js'
import { widowXml, lineMinAttr, afterIndXml, outlineXml } from '../../io/export/docxpara.js'
import { zipSync, strToU8 } from 'fflate'
import { zipParts } from '../../io/docx.js'
import { freeIds } from './ids.js'
import { dividerText, NEW_LOOKS } from '../../doc/dividers.js'
import { nodeSig, attrSig } from '../wordimport.js'
import { escXmlDv } from './view.js'
import { X as escX } from '../../io/export/xmlesc.js'
import { renumberNotes, finishParts } from './parts.js'

// ---------- שמירה ל־‎.docx ----------
export const X = escX // עותק אחד שמסנן גם תווי בקרה (io/export/xmlesc.js)
const HL_BACK = {
  '#fff2a8': 'yellow',
  '#c8f0c0': 'green',
  '#c4eef5': 'cyan',
  '#f5c8ef': 'magenta',
  '#c9d8ff': 'blue',
  '#ffc9c9': 'red',
  '#efe0a0': 'darkYellow',
  '#e6e6e6': 'lightGray',
  '#cfcfcf': 'darkGray'
}
const b64u8 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0))

// האלמנט pPr בתחילת פסקה שמורה (עם קינון נכון: pPrChange מכיל pPr פנימי)
function leadingPPr(pxml) {
  const m = /^<w:p\b[^>]*>/.exec(pxml)
  if (!m) return ''
  let i = m[0].length
  while (/\s/.test(pxml[i])) i++
  if (!pxml.startsWith('<w:pPr', i) || /[\w]/.test(pxml[i + 6])) return ''
  const re = /<(\/?)w:pPr\b[^>]*?(\/?)>/g
  re.lastIndex = i
  let depth = 0,
    mm
  while ((mm = re.exec(pxml))) {
    if (mm[1]) depth--
    else if (!mm[2]) depth++
    if (depth === 0) return pxml.slice(i, re.lastIndex)
  }
  return ''
}

export async function writeWordDocx(doc, meta, P) {
  const src = b64u8(P.b64)
  const read = zipParts(src.buffer)
  /** @type {Record<string, Uint8Array>} */
  const files = {}
  for (const name of read.names())
    if (!name.endsWith('/')) files[name] = /** @type {Uint8Array} */ (await read(name, true))
  const dec = new TextDecoder()
  const text = name => (files[name] ? dec.decode(files[name]) : null)
  const docXml = text('word/document.xml')
  const documentElement = /<w:document\b[^>]*>/.exec(docXml)?.[0]
  const bodyOpen = /<w:body\b[^>]*>/.exec(docXml)
  const head = docXml.slice(0, bodyOpen.index + bodyOpen[0].length)
  const bodyEnd = docXml.lastIndexOf('</w:body>')
  let sect = ''
  const sIdx = docXml.lastIndexOf('<w:sectPr', bodyEnd)
  if (sIdx > 0) {
    const gt = docXml.indexOf('>', sIdx)
    const end = docXml[gt - 1] === '/' ? gt + 1 : docXml.indexOf('</w:sectPr>', sIdx) + 11
    if (end > sIdx && /^\s*$/.test(docXml.slice(end, bodyEnd))) sect = docXml.slice(sIdx, end)
  }
  const tail = docXml.slice(bodyEnd)
  const styles = meta.styles
  const report = { kept: 0, rewritten: 0, newNotes: 0, images: 0 }
  const { freeRel, freeDrawing } = freeIds(files, text)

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

  const sysKind = sid => (meta.systems.find(s => s.id === sid)?.role === 'end' ? 'endnote' : 'footnote')
  function rPr(marks, txt) {
    const r = {}
    for (const m of marks) {
      const t = m.type.name
      if (t === 'wchar') {
        const w = styles.wchars?.[m.attrs.id]?.word
        if (w) r.rStyle = `<w:rStyle w:val="${X(w)}"/>`
      } else if (t === 'font')
        r.rFonts = `<w:rFonts w:ascii="${X(m.attrs.family)}" w:hAnsi="${X(m.attrs.family)}" w:cs="${X(m.attrs.family)}"/>`
      else if (t === 'bold' || t === 'dibur') r.b = '<w:b/><w:bCs/>'
      else if (t === 'italic') r.i = '<w:i/><w:iCs/>'
      else if (t === 'color') r.color = `<w:color w:val="${String(m.attrs.color).replace('#', '')}"/>`
      else if (t === 'size')
        r.sz = `<w:sz w:val="${Math.round(m.attrs.pt * 2)}"/><w:szCs w:val="${Math.round(m.attrs.pt * 2)}"/>`
      else if (t === 'highlight') r.highlight = `<w:highlight w:val="${HL_BACK[m.attrs.color] || 'yellow'}"/>`
      else if (t === 'sup') r.vertAlign = '<w:vertAlign w:val="superscript"/>'
      else if (t === 'sub') r.vertAlign = '<w:vertAlign w:val="subscript"/>'
    }
    fxRunProps(marks, r)
    if (/[֐-׿]/.test(txt) || !/[A-Za-z]/.test(txt)) r.rtl = '<w:rtl/>'
    const s = RPR_KEYS.map(k => r[k] || '').join('')
    return s ? `<w:rPr>${s}</w:rPr>` : ''
  }
  const textRuns = (t, marks) =>
    t
      .split('\t')
      .map(
        (part, i) =>
          (i ? `<w:r>${rPr(marks, part)}<w:tab/></w:r>` : '') +
          (part ? `<w:r>${rPr(marks, part)}<w:t xml:space="preserve">${X(part)}</w:t></w:r>` : '')
      )
      .join('')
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
  function runs(node) {
    let s = ''
    node.forEach(c => {
      if (c.isText) s += linkWrap(c, textRuns(c.text, c.marks))
      else if (c.type.name === 'hard_break') s += '<w:r><w:br/></w:r>'
      // הפניה – הטקסט האחרון שלה; ערך במפתח – שדה XE
      else if (c.type.name === 'xref') s += textRuns(c.attrs.cache || '', c.marks)
      else if (c.type.name === 'index_entry')
        s += `<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> XE "${X((c.attrs.sub ? c.attrs.term + ':' + c.attrs.sub : c.attrs.term).replace(/"/g, "'"))}" </w:instrText></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>`
      else if (c.type.name === 'word_object') {
        const raw = P.objects?.[c.attrs.key]
        if (!raw) throw new Error('חסר האובייקט המקורי של Word. השמירה נעצרה כדי לשמור על תוכן הקובץ הקיים.')
        s += writeObject(raw, c, P.boxTexts?.[c.attrs.key], documentElement)
      } else if (c.type.name === 'note') s += noteRun(c)
    })
    return s
  }
  function noteRun(n) {
    const o = P.notes?.[n.attrs.id]
    if (o && o[0] === nodeSig(n)) return o[1]
    const kind = sysKind(n.attrs.sys),
      part = noteParts[kind]
    const id = part.next++
    const ref = kind === 'endnote' ? P.endRef : P.footRef,
      txtStyle = kind === 'endnote' ? P.endText : P.footText
    const refPr = `<w:rPr>${ref ? `<w:rStyle w:val="${X(ref)}"/>` : '<w:vertAlign w:val="superscript"/>'}<w:rtl/></w:rPr>`
    const pp = `<w:pPr>${txtStyle ? `<w:pStyle w:val="${X(txtStyle)}"/>` : ''}<w:bidi/></w:pPr>`
    const paras = [[]]
    n.forEach(k => (k.type.name === 'hard_break' ? paras.push([]) : paras.at(-1).push(k)))
    const body = paras
      .map(
        (ks, i) =>
          `<w:p>${pp}${i === 0 ? `<w:r>${refPr}<w:${kind}Ref/></w:r><w:r><w:t xml:space="preserve"> </w:t></w:r>` : ''}${ks.map(k => (k.isText ? textRuns(k.text, k.marks) : '')).join('')}</w:p>`
      )
      .join('')
    part.added.push(`<w:${kind} w:id="${id}">${body}</w:${kind}>`)
    report.newNotes++
    return `<w:r>${refPr}<w:${kind}Reference w:id="${id}"/></w:r>`
  }
  const pageW = meta.layout.page
  function pPr(n) {
    const a = n.attrs,
      r = []
    const st = a.style ? styles.para[a.style] : null
    if (st?.word) r.push(`<w:pStyle w:val="${X(st.word)}"/>`)
    if (a.keepNext) r.push('<w:keepNext/>')
    if (a.keepTogether) r.push('<w:keepLines/>')
    if (a.breakBefore === 'page') r.push('<w:pageBreakBefore/>')
    r.push(widowXml(a))
    if (a.wnum) {
      const [id, l] = a.wnum === '0' ? ['0', '0'] : a.wnum.split(':')
      r.push(`<w:numPr><w:ilvl w:val="${+l || 0}"/><w:numId w:val="${X(id)}"/></w:numPr>`)
    }
    const ltr = a.dir === 'ltr'
    r.push(ltr ? '<w:bidi w:val="0"/>' : '<w:bidi/>')
    const sp = []
    if (a.spaceBefore != null) sp.push(`w:before="${Math.round(a.spaceBefore * 20)}"`)
    if (a.spaceAfter != null) sp.push(`w:after="${Math.round(a.spaceAfter * 20)}"`)
    if (a.lineExact) sp.push(`w:line="${Math.round(a.lineExact * 20)}" w:lineRule="exact"`)
    else if (a.lineMin) sp.push(lineMinAttr(a))
    else if (a.lineHeight) sp.push(`w:line="${Math.round(a.lineHeight * 240)}" w:lineRule="auto"`)
    if (sp.length) r.push(`<w:spacing ${sp.join(' ')}/>`)
    const size = a.size || st?.size || 11
    const tw = em => Math.round(em * size * 20)
    if (a.indent != null || a.firstIndent != null)
      r.push(
        `<w:ind${a.indent != null ? ` w:left="${tw(a.indent)}"` : ''}${a.firstIndent > 0 ? ` w:firstLine="${tw(a.firstIndent)}"` : a.firstIndent < 0 ? ` w:hanging="${tw(-a.firstIndent)}"` : a.firstIndent === 0 ? ' w:firstLine="0"' : ''}/>`
      )
    r.push(afterIndXml(a))
    if (a.align) {
      const v =
        a.align === 'justify'
          ? 'both'
          : a.align === 'center'
            ? 'center'
            : (a.align === 'right') !== ltr
              ? 'left'
              : 'right'
      r.push(`<w:jc w:val="${v}"/>`)
    }
    r.push(outlineXml(a))
    return `<w:pPr>${r.join('')}</w:pPr>`
  }
  function para(n) {
    const o = P.orig?.[n.attrs.id]
    if (o && o[0] === nodeSig(n)) {
      report.kept++
      return o[1]
    }
    report.rewritten++
    const ppr = o && o[2] === attrSig(n) ? leadingPPr(o[1]) || pPr(n) : pPr(n)
    return `<w:p>${ppr}${runs(n)}</w:p>`
  }
  // תמונות חדשות
  const rels = []
  const media = []
  function image(n) {
    const o = P.orig?.[n.attrs.id]
    if (o && o[0] === nodeSig(n)) {
      report.kept++
      return o[1]
    }
    const m = /^data:image\/(png|jpe?g|gif);base64,(.*)$/i.exec(n.attrs.src || '')
    if (!m) return ''
    const ext = m[1].toLowerCase() === 'png' ? 'png' : m[1].toLowerCase() === 'gif' ? 'gif' : 'jpeg'
    const k = media.length + 1
    let nm = `ktavya-image${k}.${ext}`
    while (files['word/media/' + nm]) nm = 'k' + nm
    const bytes = b64u8(m[2])
    media.push(['word/media/' + nm, bytes, ext])
    const rid = freeRel('rIdKtavya')
    rels.push(
      `<Relationship Id="${rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${nm}"/>`
    )
    const textW = (pageW.w - (pageW.inner || 20) - (pageW.outer || 20)) * 36000
    const cx = Math.round((textW * Math.min(100, Math.max(5, n.attrs.width || 60))) / 100)
    const nat = n.attrs.natW && n.attrs.natH ? n.attrs.natH / n.attrs.natW : 0.75
    const cy = Math.round(cx * nat)
    report.images++
    const id = freeDrawing()
    return `<w:p><w:pPr><w:bidi/><w:jc w:val="center"/></w:pPr><w:r><w:drawing><wp:inline xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${id}" name="תמונה ${k}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${id}" name="${nm}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`
  }
  function table(n) {
    const first = n.firstChild?.firstChild?.firstChild
    const sk = first && P.tables?.[first.attrs.id]
    const same =
      sk && sk.rows.length === n.childCount && sk.rows.every((r, i) => r.cells.length === n.child(i).childCount)
    let cols = 0
    n.forEach(r => {
      let c = 0
      r.forEach(x => {
        c += x.attrs.colspan || 1
      })
      cols = Math.max(cols, c)
    })
    let s =
      '<w:tbl>' +
      (same
        ? sk.pre
        : `<w:tblPr><w:bidiVisual/><w:tblW w:w="5000" w:type="pct"/><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(b => `<w:${b} w:val="single" w:sz="4" w:space="0" w:color="auto"/>`).join('')}</w:tblBorders></w:tblPr><w:tblGrid>${'<w:gridCol w:w="' + Math.round(9000 / Math.max(1, cols)) + '"/>'.repeat(Math.max(1, cols))}</w:tblGrid>`)
    n.forEach((row, o, ri) => {
      s += '<w:tr>' + (same ? sk.rows[ri].trPr : '')
      row.forEach((cell, o2, ci) => {
        const tcPr = same
          ? sk.rows[ri].cells[ci]
          : cell.attrs.colspan > 1
            ? `<w:tcPr><w:gridSpan w:val="${cell.attrs.colspan}"/></w:tcPr>`
            : ''
        let inner = ''
        cell.forEach(p => {
          inner += block(p)
        })
        s += `<w:tc>${tcPr}${inner || '<w:p/>'}</w:tc>`
      })
      s += '</w:tr>'
    })
    return s + '</w:tbl>'
  }
  function block(n) {
    const t = n.type.name
    if (t === 'paragraph' || t === 'heading') return para(n)
    if (t === 'table') return table(n)
    if (t === 'image') return image(n)
    if (t === 'page_break') return '<w:p><w:r><w:br w:type="page"/></w:r></w:p>'
    if (t === 'column_break') return '<w:p><w:r><w:br w:type="column"/></w:r></w:p>'
    if (t === 'divider')
      return (
        '<w:p><w:pPr><w:bidi/><w:jc w:val="center"/></w:pPr><w:r><w:t xml:space="preserve">' +
        escXmlDv(n.attrs.caption || NEW_LOOKS.has(n.attrs.kind) ? dividerText(n) : '❦') +
        '</w:t></w:r></w:p>'
      )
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
  let body = ''
  doc.forEach(n => {
    body += block(n)
  })
  body = renumberNotes(body, noteParts)
  files['word/document.xml'] = strToU8(head + body + sect + tail)
  finishParts({ files, text, body, noteParts, rels, media, meta, styles })
  const out = zipSync(files, { level: 6 })
  return { bytes: out, report }
}
