// ייצוא: HTML, טקסט, Markdown, Word (DOCX)
import { zipSync, strToU8 } from 'fflate'
import { DOMSerializer } from 'prosemirror-model'
import { schema } from '../doc/schema.js'
import { dividerText, NEW_LOOKS } from '../doc/dividers.js'
import { computeNumbering, listLabels } from '../editor/plugins.js'
import { docCSS, markPlacement } from '../doc/docstyles.js'
import { escapeHtml, gematria } from '../util.js'

function notesBySystem(doc, meta) {
  const num = computeNumbering(doc, meta)
  const byId = new Map()
  doc.descendants(n => { if (n.type.name === 'note') byId.set(n.attrs.id, n); return true })
  const groups = meta.systems.map(s => ({ sys: s, ids: num.order.filter(id => num.labels.get(id).sys === s.id) }))
  return { num, byId, groups }
}

// ---------- HTML ----------
export function exportHTML(doc, meta, opts = {}) {
  const { num, byId, groups } = notesBySystem(doc, meta)
  const nodes = DOMSerializer.nodesFromSchema(schema)
  let ser
  ser = new DOMSerializer({
    ...nodes,
    note(node) {
      const a = document.createElement('a')
      const l = num.labels.get(node.attrs.id)
      a.className = 'nmark'; a.href = '#n-' + node.attrs.id; a.id = 'r-' + node.attrs.id
      a.textContent = l ? (l.mark || '*') : '*'
      return { dom: a }
    },
    heading(node) {
      const { dom, contentDOM } = DOMSerializer.renderSpec(document, schema.nodes.heading.spec.toDOM(node))
      const pre = num.heads.get(node.attrs.id)
      if (pre) contentDOM.append(pre + ' ')
      contentDOM.append(ser.serializeFragment(node.content))
      return { dom }
    },
  }, DOMSerializer.marksFromSchema(schema))
  const body = document.createElement('div')
  body.className = 'ky-doc'
  body.append(ser.serializeFragment(doc.content))
  const ll = listLabels(doc)
  body.querySelectorAll('li').forEach((li, i) => { if (ll[i]) li.dataset.label = ll[i].label })
  for (const g of groups) {
    if (!g.ids.length) continue
    const sec = document.createElement('section')
    sec.className = 'notes'
    const h = document.createElement('h2'); h.textContent = g.sys.name; sec.append(h)
    for (const id of g.ids) {
      const p = document.createElement('p'); p.id = 'n-' + id
      const a = document.createElement('a'); a.href = '#r-' + id; a.className = 'back'; a.textContent = num.labels.get(id).label || '↩'
      p.append(a, ' ', ser.serializeFragment(byId.get(id).content))
      sec.append(p)
    }
    body.append(sec)
  }
  const css = docCSS(meta, '.ky-doc') + `
body{max-width:820px;margin:30px auto;padding:0 20px;direction:rtl;background:#fff}
.ky-doc figure.img{margin:.6em auto;position:relative;max-width:100%}.ky-doc figure.img.al-right{margin-right:0;margin-left:auto}.ky-doc figure.img.al-left{margin-left:0;margin-right:auto}
.ky-doc figure.img .imgbox{position:relative;width:100%}.ky-doc figure.img .imgbox.crop{overflow:hidden}.ky-doc figure.img .imgbox>img{display:block;width:100%;height:auto}
.ky-doc figure.img figcaption{text-align:center;font-size:.82em;margin-top:.3em}.ky-doc figure.img.wrap{float:right;margin:.15em 0 .3em 1em}.ky-doc figure.img.wrap.al-left{float:left;margin:.15em 1em .3em 0}
.ky-doc section.titlepage{min-height:60vh;display:flex;flex-direction:column;justify-content:center;page-break-after:always;border-bottom:1px solid #ccc;margin-bottom:2em}
.ky-doc .nmark{font-weight:700;text-decoration:none;color:#7a4b12;font-size:.8em;vertical-align:super;line-height:0}
.ky-doc section.notes{border-top:1px solid #999;margin-top:2em;font-size:.88em}
.ky-doc section.notes h2{font-size:1.1em}
.ky-doc section.notes p{margin:.3em 0}
.ky-doc a.back{font-weight:700;text-decoration:none;color:#7a4b12}
.ky-doc li{position:relative;list-style:none}.ky-doc li::before{content:attr(data-label);position:absolute;right:-1.7em}
.ky-doc .lead,.ky-doc .cs-dibur{font-weight:700}.ky-doc .cs-spaced{letter-spacing:.2em}
.ky-doc .deco-frame{border:3px double #444;padding:.2em 1em;width:fit-content;margin-inline:auto}
.ky-doc .pagebreak{break-after:page}`
  return `<!DOCTYPE html><html lang="he" dir="rtl"><head><meta charset="utf-8"><title>${escapeHtml(meta.title)}</title><style>${css}</style></head><body>${body.outerHTML}</body></html>`
}

// ---------- טקסט ----------
function inlineText(node, num, opts) {
  let s = ''
  node.forEach(c => {
    if (c.isText) s += c.text
    else if (c.type.name === 'note') { const l = num.labels.get(c.attrs.id); s += opts.md ? `[^${encodeURIComponent(c.attrs.id)}]` : (l && l.mark ? l.mark : '') }
    else if (c.type.name === 'hard_break') s += '\n'
  })
  return s
}
function mdInline(node, num) {
  let s = ''
  node.forEach(c => {
    if (c.isText) {
      let t = c.text
      if (c.marks.some(m => m.type.name === 'bold' || m.type.name === 'dibur')) t = `**${t}**`
      if (c.marks.some(m => m.type.name === 'italic')) t = `*${t}*`
      s += t
    } else if (c.type.name === 'note') s += `[^${encodeURIComponent(c.attrs.id)}]`
    else if (c.type.name === 'hard_break') s += '  \n'
  })
  return s
}

export function exportText(doc, meta, md = false) {
  const { num, byId, groups } = notesBySystem(doc, meta)
  const out = []
  const ll = listLabels(doc)
  let li = 0
  function block(n, depth = 0) {
    const t = n.type.name
    if (t === 'heading') { const pre = num.heads.get(n.attrs.id); out.push((md ? '#'.repeat(n.attrs.level) + ' ' : '') + (pre ? pre + ' ' : '') + (md ? mdInline(n, num) : inlineText(n, num, {}))); out.push('') }
    else if (t === 'paragraph') { out.push(md ? mdInline(n, num) : inlineText(n, num, {})); out.push('') }
    else if (t === 'ordered_list' || t === 'bullet_list') {
      n.forEach(item => {
        const lab = ll[li++] ? ll[li - 1].label : '•'
        item.forEach((c, o, i) => {
          if (i === 0 && c.type.name === 'paragraph') out.push('  '.repeat(depth) + (md ? (t === 'bullet_list' ? '- ' : '1. ') : lab + ' ') + (md ? mdInline(c, num) : inlineText(c, num, {})))
          else block(c, depth + 1)
        })
      })
      out.push('')
    }
    else if (t === 'page_break') out.push(md ? '\n---\n' : '\f')
    else if (t === 'divider') out.push(md ? (n.attrs.caption ? '\n*** ' + n.attrs.caption + ' ***\n' : '\n***\n') : dividerText(n))
    else if (t === 'table') {
      n.forEach((row, offset, index) => {
        const cells = mapChildren(row, cell => {
          const parts = []
          cell.descendants(child => {
            if (!child.isTextblock) return true
            parts.push(md ? mdInline(child, num) : inlineText(child, num, {}))
            return false
          })
          const text = parts.join(md ? '<br>' : ' ')
          return md ? text.replace(/\|/g, '\\|').replace(/\n/g, '<br>') : text
        })
        out.push(md ? '| ' + cells.join(' | ') + ' |' : cells.join('\t'))
        if (md && !index) out.push('| ' + cells.map(() => '---').join(' | ') + ' |')
      })
      out.push('')
    }
    else if (t === 'blockquote' || t === 'title_page') n.forEach(c => block(c, depth))
    else if (t === 'image') out.push(n.attrs.caption ? '[תמונה: ' + n.attrs.caption + ']' : '[תמונה]')
  }
  doc.forEach(n => block(n))
  for (const g of groups) {
    if (!g.ids.length) continue
    out.push('', md ? '## ' + g.sys.name : '==== ' + g.sys.name + ' ====', '')
    for (const id of g.ids) {
      const l = num.labels.get(id)
      const content = md ? mdInline(byId.get(id), num) : inlineText(byId.get(id), num, {})
      out.push(md ? `[^${encodeURIComponent(id)}]: ${content}` : `${l.label || '*'} ${content}`)
      if (md) out.push('')
    }
  }
  return out.join('\n')
}
function mapChildren(n, f) { const a = []; n.forEach(c => a.push(f(c))); return a }

// ---------- DOCX ----------
export const KTAVYA_NS = 'urn:ktavya:meta'
const X = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export function exportDOCX(doc, meta, opts = {}) {
  const mode = opts.modes || {} // sysId -> end | footnote | inline | omit
  const { num, byId, groups } = notesBySystem(doc, meta)
  const modeOf = sid => { if (mode[sid]) return mode[sid]; const r = (meta.systems.find(s => s.id === sid) || {}).role; return r === 'foot' ? 'footnote' : r === 'end' ? 'endnote' : r === 'side' ? 'inline' : 'end' }
  let bm = 1
  const footnotes = [], endnotes = []
  // 2.7: גשר ל־Word – לכל מערכת סגנון משלה בהערות השוליים/הסיום ("כתביא – <שם המערכת>"), כדי שבייבוא חזרה כל הערה תחזור למערכת שלה
  const sysKey = sid => String(sid).replace(/[^A-Za-z0-9]/g, '') || 'x'
  const noteStyle = sid => meta.systems.some(s => s.id === sid) ? 'KtavyaNote_' + sysKey(sid) : null
  const refStyle = sid => meta.systems.some(s => s.id === sid) ? 'KtavyaRef_' + sysKey(sid) : (modeOf(sid) === 'endnote' ? 'EndnoteReference' : 'FootnoteReference')
  const P = meta.styles.para
  const ll = listLabels(doc)
  let liIdx = 0

  const FMAP = opts.mapFonts ? { 'Frank Ruhl Libre': 'FrankRuehl', 'David Libre': 'David', 'Noto Serif Hebrew': 'Times New Roman', 'Noto Rashi Hebrew': 'Guttman Rashi' } : {}
  const mf = f => (f && FMAP[f]) || f
  function rPr(marks, extra = {}) {
    const r = ['<w:rtl/>']
    let font = extra.font, size = extra.size
    for (const m of marks) {
      const t = m.type.name
      if (t === 'bold' || t === 'dibur') r.push('<w:b/><w:bCs/>')
      if (t === 'italic') r.push('<w:i/><w:iCs/>')
      if (t === 'underline') r.push('<w:u w:val="single"/>')
      if (t === 'strike') r.push('<w:strike/>')
      if (t === 'sup') r.push('<w:vertAlign w:val="superscript"/>')
      if (t === 'sub') r.push('<w:vertAlign w:val="subscript"/>')
      if (t === 'color') r.push(`<w:color w:val="${m.attrs.color.replace('#', '')}"/>`)
      if (t === 'highlight') r.push('<w:highlight w:val="yellow"/>')
      if (t === 'font') font = m.attrs.family
      if (t === 'size') size = m.attrs.pt
      if (t === 'scale') size = (size || meta.styles.para.body?.size || 12) * m.attrs.pct / 100
      if (t === 'spaced') r.push('<w:spacing w:val="40"/>')
      if (t === 'rashi' || t === 'inline_note') { font = meta.styles.chars.rashi.font || font; size = (size || 12) * 0.85 }
      if (t === 'source') size = (size || 12) * 0.85
    }
    if (extra.bold) r.push('<w:b/><w:bCs/>')
    if (extra.sup) r.push('<w:vertAlign w:val="superscript"/>')
    if (extra.sub) r.push('<w:vertAlign w:val="subscript"/>')
    if (extra.raisePt) r.push(`<w:position w:val="${Math.round(extra.raisePt * 2)}"/>`)
    if (font) { font = mf(font); r.push(`<w:rFonts w:ascii="${X(font)}" w:hAnsi="${X(font)}" w:cs="${X(font)}"/>`) }
    if (size) r.push(`<w:sz w:val="${Math.round(size * 2)}"/><w:szCs w:val="${Math.round(size * 2)}"/>`)
    if (extra.color) r.push(`<w:color w:val="${extra.color}"/>`)
    return '<w:rPr>' + r.join('') + '</w:rPr>'
  }
  function textRun(t, marks, extra) {
    return t.split('\t').map((part, i) => (i ? `<w:r>${rPr(marks, extra)}<w:tab/></w:r>` : '') + (part ? `<w:r>${rPr(marks, extra)}<w:t xml:space="preserve">${X(part)}</w:t></w:r>` : '')).join('')
  }
  function inline(node, extra = {}, leadTo = 0) {
    let out = ''
    let pos = 0
    node.forEach(c => {
      const isLead = pos < leadTo
      const ex = isLead ? { ...extra, bold: true } : extra
      if (c.isText && isLead && pos + c.text.length > leadTo) {
        const k = leadTo - pos
        out += textRun(c.text.slice(0, k), c.marks, ex) + textRun(c.text.slice(k), c.marks, extra)
      } else if (c.isText) out += textRun(c.text, c.marks, ex)
      else if (c.type.name === 'hard_break') out += '<w:r><w:br/></w:r>'
      else if (c.type.name === 'note') out += noteRef(c)
      pos += c.nodeSize
    })
    return out
  }
  function noteRef(n) {
    const id = n.attrs.id
    const m = modeOf(n.attrs.sys)
    const l = num.labels.get(id)
    if (m === 'omit') return ''
    if (m === 'inline') return textRun(' (', [], {}) + inline(n, { size: 10 }) + textRun(')', [], {})
    if (m === 'footnote') {
      const fid = footnotes.length + 1
      footnotes.push({ fid, n })
      return `<w:r><w:rPr><w:rStyle w:val="${refStyle(n.attrs.sys)}"/><w:rtl/></w:rPr><w:footnoteReference w:id="${fid}"/></w:r>`
    }
    if (m === 'endnote') {
      const eid = endnotes.length + 1
      endnotes.push({ eid, n })
      return `<w:r><w:rPr><w:rStyle w:val="${refStyle(n.attrs.sys)}"/><w:rtl/></w:rPr><w:endnoteReference w:id="${eid}"/></w:r>`
    }
    const b = bm++
    const lab = l ? (l.mark || '*') : '*'
    return `<w:bookmarkStart w:id="${b}" w:name="r_${X(id)}"/><w:hyperlink w:anchor="n_${X(id)}"><w:r>${rPr([], markRunProps(meta.systems.find(s => s.id === n.attrs.sys) || {}))}<w:t xml:space="preserve">${X(lab)}</w:t></w:r></w:hyperlink><w:bookmarkEnd w:id="${b}"/>`
  }
  function pPr(node, opts2 = {}) {
    const a = node.attrs || {}
    const st = node.type.name === 'paragraph' ? (P[a.style || meta.settings.defaultStyle] || P.body) : null
    const align = a.align || (st && st.align) || (node.type.name === 'heading' ? (meta.styles.heading[a.level] || {}).align : 'both')
    const jc = { justify: 'both', right: 'right', left: 'left', center: 'center', both: 'both' }[align] || 'both'
    const r = []
    if (opts2.style) r.push(`<w:pStyle w:val="${opts2.style}"/>`)
    if (a.keepNext || node.type.name === 'heading') r.push('<w:keepNext/>')
    if (a.keepTogether) r.push('<w:keepLines/>')
    if (a.breakBefore) r.push('<w:pageBreakBefore/>')
    if (opts2.num) r.push(`<w:numPr><w:ilvl w:val="${opts2.num.ilvl}"/><w:numId w:val="${opts2.num.numId}"/></w:numPr>`)
    r.push(a.dir === 'ltr' ? '<w:bidi w:val="0"/>' : '<w:bidi/>')
    const sa = a.spaceAfter != null ? a.spaceAfter : st ? st.spaceAfter : 6
    const lh = a.lineHeight || (st && st.lh) || 1.3
    const sb = a.spaceBefore != null ? a.spaceBefore : (st && st.spaceBefore) || 0
    // 2.6: ריווח מדויק (lineExact) ← w:lineRule="exact"; הזחה תלויה ← w:hanging
    const line = a.lineExact ? `w:line="${Math.round(a.lineExact * 20)}" w:lineRule="exact"` : `w:line="${Math.round(lh * 200)}" w:lineRule="auto"`
    r.push(`<w:spacing w:before="${Math.round(sb * 20)}" w:after="${Math.round(sa * 20)}" ${line}/>`)
    const ind = (a.indent || (st && st.indent) || 0) + (opts2.indent || 0)
    const fi = a.firstIndent != null ? a.firstIndent : (st && st.firstIndent) || 0
    if (!opts2.num && (ind || fi)) r.push(`<w:ind w:start="${Math.round(ind * 240)}"${fi > 0 ? ` w:firstLine="${Math.round(fi * 240)}"` : fi < 0 ? ` w:hanging="${Math.round(-fi * 240)}"` : ''}/>`)
    r.push(`<w:jc w:val="${jc === 'right' ? 'start' : jc === 'left' ? 'end' : jc}"/>`)
    const font = a.font || (st && st.font)
    const size = a.size || (st && st.size)
    r.push(rPr([], { font, size }))
    return '<w:pPr>' + r.join('') + '</w:pPr>'
  }
  // רשימות: abstractNum אחד לכל סוג, ומופע num לכל רשימה (התחלה מחדש) או המשך של הקודמת
  const LISTFMT = { decimal: ['decimal', '%L.'], heb: ['hebrew1', '%L.'], 'heb-paren': ['hebrew1', '%L)'], 'heb-g': ['hebrew1', '%L׳'], alpha: ['lowerLetter', '%L.'], bullet: ['bullet', '•'] }
  const absIds = new Map(), nums = [], lastNum = new Map()
  function listNum(kind, start, cont, depth) {
    if (!LISTFMT[kind]) kind = 'decimal'
    if (!absIds.has(kind)) absIds.set(kind, absIds.size + 1)
    const key = kind + ':' + depth
    if (cont && lastNum.has(key)) return lastNum.get(key)
    const id = nums.length + 1
    nums.push({ id, abs: absIds.get(kind), start, depth })
    lastNum.set(key, id)
    return id
  }
  function numberingXml() {
    const bullets = ['•', '◦', '▪', '–']
    let x = ''
    for (const [kind, abs] of absIds) {
      const [fmt, text] = LISTFMT[kind]
      x += `<w:abstractNum w:abstractNumId="${abs}"><w:multiLevelType w:val="hybridMultilevel"/>`
      for (let l = 0; l < 9; l++) {
        const t2 = fmt === 'bullet' ? bullets[l % 4] : text.replace('%L', '%' + (l + 1))
        x += `<w:lvl w:ilvl="${l}"><w:start w:val="1"/><w:numFmt w:val="${fmt}"/><w:lvlText w:val="${X(t2)}"/><w:lvlJc w:val="left"/><w:pPr><w:bidi/><w:ind w:start="${360 * (l + 1)}" w:hanging="360"/></w:pPr><w:rPr><w:rtl/></w:rPr></w:lvl>`
      }
      x += '</w:abstractNum>'
    }
    for (const n of nums) x += `<w:num w:numId="${n.id}"><w:abstractNumId w:val="${n.abs}"/><w:lvlOverride w:ilvl="${Math.min(n.depth, 8)}"><w:startOverride w:val="${n.start}"/></w:lvlOverride></w:num>`
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">${x}</w:numbering>`
  }
  function para(node, extraInd = 0, prefix = '', num = null) {
    const st = P[node.attrs.style || meta.settings.defaultStyle] || P.body
    const lead = node.attrs.lead != null ? node.attrs.lead : st.lead
    let leadTo = 0
    if (lead) {
      let words = 0, pos = 0
      node.forEach(c => { if (words >= lead) return; if (c.isText) { const m = c.text.match(/\S+\s*/g) || []; let k = 0; for (const w of m) { if (words >= lead) break; k += w.length; words++ } leadTo = pos + k } pos += c.nodeSize })
    }
    const font = node.attrs.font || st.font, size = node.attrs.size || st.size
    const fl = takeFloat()
    return `<w:p>${pPr(node, { indent: extraInd, num })}${fl}${prefix ? textRun(prefix + ' ', [], { font, size, bold: true }) : ''}${inline(node, { font, size }, leadTo)}</w:p>`
  }
  function block(n, depth = 0) {
    const t = n.type.name
    if (t === 'paragraph') return para(n, depth * 1.5)
    if (t === 'heading') {
      const h = meta.styles.heading[n.attrs.level] || {}
      const pre = num.heads.get(n.attrs.id)
      const fl = takeFloat()
      return `<w:p>${pPr(n, { style: 'Heading' + n.attrs.level })}${fl}${pre ? textRun(pre + ' ', [], { font: h.font, size: h.size, bold: true }) : ''}${inline(n, { font: h.font, size: h.size, bold: true })}</w:p>`
    }
    if (t === 'ordered_list' || t === 'bullet_list') {
      // מספור אוטומטי אמיתי של Word (numbering.xml): הרשימה נשארת ממוספרת גם כשעורכים אותה ב־Word
      const kind = t === 'bullet_list' ? 'bullet' : (n.attrs.kind || 'decimal')
      const numId = listNum(kind, t === 'ordered_list' ? (n.attrs.order || 1) : 1, t === 'ordered_list' && n.attrs.cont, depth)
      let s = ''
      n.forEach(item => {
        liIdx++
        item.forEach((c, o, i) => { s += (i === 0 && c.type.name === 'paragraph') ? para(c, 0, '', { numId, ilvl: Math.min(depth, 8) }) : block(c, depth + 1) })
      })
      return s
    }
    if (t === 'blockquote') { let s = ''; n.forEach(c => { s += block(c, depth + 1) }); return s }
    if (t === 'page_break') return '<w:p><w:r><w:br w:type="page"/></w:r></w:p>'
    if (t === 'divider') return `<w:p><w:pPr><w:bidi/><w:jc w:val="center"/></w:pPr>${textRun(n.attrs.caption || NEW_LOOKS.has(n.attrs.kind) ? dividerText(n) : n.attrs.kind === 'stars' ? '✻   ✻   ✻' : '❦', [], {})}</w:p>`
    if (t === 'toc') return `<w:p><w:pPr><w:bidi/></w:pPr><w:fldSimple w:instr=" TOC \\o &quot;1-4&quot; \\h "><w:r><w:t>תוכן עניינים – יש לעדכן בוורד (F9)</w:t></w:r></w:fldSimple></w:p>`
    if (t === 'image') return image(n)
    // דף שער: עמוד משלו, התוכן כשליש מהעמוד למטה
    if (t === 'title_page') {
      let out = '', i = 0
      n.forEach(c => { let x = para(c); if (i++ === 0) x = x.replace('<w:pPr>', `<w:pPr>${n === doc.firstChild ? '' : '<w:pageBreakBefore/>'}`).replace(/<w:spacing w:before="\d+"/, `<w:spacing w:before="${Math.round((pg.h - pg.top - pg.bottom) * 56.7 * 0.28)}"`); out += x })
      return out + '<w:p><w:r><w:br w:type="page"/></w:r></w:p>'
    }
    if (t === 'table') {
      let s = '<w:tbl><w:tblPr><w:bidiVisual/><w:tblW w:w="5000" w:type="pct"/><w:tblBorders>' + ['top', 'start', 'bottom', 'end', 'insideH', 'insideV'].map(b => `<w:${b} w:val="single" w:sz="4" w:color="888888"/>`).join('') + '</w:tblBorders></w:tblPr>'
      // שורת כותרת חוזרת בכל עמוד, ושורה לא נשברת באמצע
      n.forEach((r, o, ri) => {
        const isHead = ri === 0 && r.childCount && [...Array(r.childCount).keys()].every(i => r.child(i).type.name === 'table_header')
        s += '<w:tr><w:trPr><w:cantSplit/>' + (isHead ? '<w:tblHeader/>' : '') + '</w:trPr>'
        r.forEach(c => {
          const span = c.attrs.colspan > 1 ? `<w:gridSpan w:val="${c.attrs.colspan}"/>` : ''
          const shade = c.type.name === 'table_header' ? '<w:shd w:val="clear" w:color="auto" w:fill="EFEBE2"/>' : ''
          s += `<w:tc><w:tcPr>${span}${shade}</w:tcPr>`; let inner = ''; c.forEach(p => { inner += block(p) }); s += (inner || '<w:p/>') + '</w:tc>'
        })
        s += '</w:tr>'
      })
      return s + '</w:tbl>'
    }
    return ''
  }
  // תמונות: מוטמעות בקובץ (רק תמונות מקומיות מסוג data:)
  const media = []
  function imgSize(bytes, type) {
    try {
      if (type === 'png') return [(bytes[16] << 24 | bytes[17] << 16 | bytes[18] << 8 | bytes[19]) >>> 0, (bytes[20] << 24 | bytes[21] << 16 | bytes[22] << 8 | bytes[23]) >>> 0]
      if (type === 'gif') return [bytes[6] | bytes[7] << 8, bytes[8] | bytes[9] << 8]
      if (type === 'jpeg') {
        let i = 2
        while (i < bytes.length) {
          if (bytes[i] !== 0xFF) { i++; continue }
          const m = bytes[i + 1], len = bytes[i + 2] << 8 | bytes[i + 3]
          if (m >= 0xC0 && m <= 0xCF && m !== 0xC4 && m !== 0xC8 && m !== 0xCC) return [bytes[i + 7] << 8 | bytes[i + 8], bytes[i + 5] << 8 | bytes[i + 6]]
          i += 2 + len
        }
      }
    } catch (e) { }
    return [4, 3]
  }
  // תמונה בעטיפת טקסט נכנסת לתחילת הפסקה שאחריה (מ־2.2)
  let floatRun = ''
  function takeFloat() { const f = floatRun; floatRun = ''; return f }
  function image(n) {
    const a = n.attrs
    const m = /^data:image\/(png|jpe?g|gif);base64,(.*)$/i.exec(a.src || '')
    const jc = { right: 'start', left: 'end', center: 'center' }[a.align] || 'center'
    if (!m) return `<w:p><w:pPr><w:bidi/><w:jc w:val="center"/></w:pPr>${textRun('[תמונה]', [], {})}</w:p>`
    const type = m[1].toLowerCase().replace('jpg', 'jpeg'), bin = atob(m[2]), bytes = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
    const k = media.length + 1, ext = type === 'jpeg' ? 'jpg' : type
    media.push({ name: `image${k}.${ext}`, bytes, rid: 'rIdImg' + k, ext, type })
    let [pw, ph] = imgSize(bytes, type)
    // חיתוך: srcRect באלפיות אחוז, והיחס לפי החלק שנשאר
    const cl = +a.cropL || 0, cr = +a.cropR || 0, ct = +a.cropT || 0, cb = +a.cropB || 0
    const crop = cl || cr || ct || cb ? `<a:srcRect l="${Math.round(cl * 1000)}" t="${Math.round(ct * 1000)}" r="${Math.round(cr * 1000)}" b="${Math.round(cb * 1000)}"/>` : ''
    pw = (pw || 4) * (100 - cl - cr) / 100; ph = (ph || 3) * (100 - ct - cb) / 100
    const textW = (pg.w - pg.inner - pg.outer) * 36000 // EMU
    const cx = Math.round(textW * Math.min(100, Math.max(5, a.width || 60)) / 100), cy = Math.round(cx * ph / pw)
    const pic = `<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${k}" name="${X(media.at(-1).name)}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rIdImg${k}"/>${crop}<a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic>`
    const WP = 'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"'
    const capP = a.caption ? `<w:p><w:pPr><w:pStyle w:val="Caption"/><w:bidi/><w:jc w:val="center"/></w:pPr>${textRun(a.caption, [], { size: 10 })}</w:p>` : ''
    // עיגון לראש או לתחתית העמוד: תמונה צפה ביחס לשוליים, הטקסט מעליה ומתחתיה
    if (a.anchor === 'top' || a.anchor === 'bottom') {
      const h = { right: 'right', left: 'left', center: 'center' }[a.align] || 'center'
      return `<w:p><w:pPr><w:bidi/><w:spacing w:after="0"/></w:pPr><w:r><w:drawing><wp:anchor ${WP} distT="0" distB="114300" distL="0" distR="0" simplePos="0" relativeHeight="${k}" behindDoc="0" locked="0" layoutInCell="1" allowOverlap="0"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="margin"><wp:align>${h}</wp:align></wp:positionH><wp:positionV relativeFrom="margin"><wp:align>${a.anchor}</wp:align></wp:positionV><wp:extent cx="${cx}" cy="${cy}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapTopAndBottom/><wp:docPr id="${k}" name="תמונה ${k}"${a.caption ? ` descr="${X(a.caption)}"` : ''}/>${pic}</wp:anchor></w:drawing></w:r></w:p>` + capP
    }
    if (a.wrap === 'around') {
      const h = a.align === 'left' ? 'left' : 'right'
      floatRun = `<w:r><w:drawing><wp:anchor ${WP} distT="0" distB="57150" distL="114300" distR="114300" simplePos="0" relativeHeight="${k}" behindDoc="0" locked="0" layoutInCell="1" allowOverlap="0"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="column"><wp:align>${h}</wp:align></wp:positionH><wp:positionV relativeFrom="paragraph"><wp:posOffset>0</wp:posOffset></wp:positionV><wp:extent cx="${cx}" cy="${cy}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapSquare wrapText="bothSides"/><wp:docPr id="${k}" name="תמונה ${k}"${a.caption ? ` descr="${X(a.caption)}"` : ''}/>${pic}</wp:anchor></w:drawing></w:r>`
      return ''
    }
    let s = `<w:p><w:pPr><w:keepNext/><w:bidi/><w:jc w:val="${jc}"/></w:pPr><w:r><w:drawing><wp:inline ${WP}><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${k}" name="תמונה ${k}"/>${pic}</wp:inline></w:drawing></w:r></w:p>`
    return s + capP
  }
  const pg = meta.layout.page
  let body = ''
  doc.forEach(n => { body += block(n) })
  if (floatRun) body += `<w:p>${takeFloat()}</w:p>`
  // סדרות הערות בסוף
  for (const g of groups) {
    const ids = g.ids.filter(id => modeOf(g.sys.id) === 'end')
    if (!ids.length) continue
    body += `<w:p><w:pPr><w:pStyle w:val="Heading2"/><w:bidi/><w:jc w:val="center"/></w:pPr>${textRun(g.sys.name, [], { bold: true })}</w:p>`
    for (const id of ids) {
      const b = bm++
      const l = num.labels.get(id)
      const N = P.note || P.body
      body += `<w:p><w:pPr><w:bidi/><w:jc w:val="both"/><w:spacing w:after="60"/></w:pPr><w:bookmarkStart w:id="${b}" w:name="n_${X(id)}"/><w:hyperlink w:anchor="r_${X(id)}"><w:r>${rPr([], { bold: true, color: '7A4B12', font: N.font, size: N.size })}<w:t xml:space="preserve">${X(l.label || '↩')}</w:t></w:r></w:hyperlink><w:bookmarkEnd w:id="${b}"/>${textRun(' ', [], {})}${inline(byId.get(id), { font: N.font, size: N.size })}</w:p>`
    }
  }
  const tw = mm => Math.round(mm / 25.4 * 1440)
  // כותרת עליונה ומספרי עמודים כמו בעימוד
  const fnSys = meta.systems.find(s => modeOf(s.id) === 'footnote')
  const fnFmt = fnSys && /heb/.test(fnSys.markFmt || '') ? 'hebrew1' : 'decimal'
  const enSys = meta.systems.find(s => modeOf(s.id) === 'endnote')
  const enFmt = enSys && /heb/.test(enSys.markFmt || '') ? 'hebrew1' : 'decimal'
  const pnFmt = /heb/.test(pg.pageNumFmt || 'heb') ? 'hebrew1' : 'decimal'
  const headerText = pg.header ? (pg.headerText && !['title', 'auto'].includes(pg.headerText) ? pg.headerText : meta.title) : ''
  const hasNum = pg.pageNum && pg.pageNum !== 'none'
  const numTop = hasNum && pg.pageNum.startsWith('top'), numOuter = hasNum && pg.pageNum.includes('outer')
  const pageField = '<w:r><w:rPr><w:rtl/></w:rPr><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:rPr><w:rtl/></w:rPr><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r><w:rPr><w:rtl/></w:rPr><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:rPr><w:rtl/></w:rPr><w:t>1</w:t></w:r><w:r><w:rPr><w:rtl/></w:rPr><w:fldChar w:fldCharType="end"/></w:r>'
  const hfPart = (tag, inner) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:${tag} xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">${inner}</w:${tag}>`
  const numPara = jc => `<w:p><w:pPr><w:bidi/><w:jc w:val="${jc}"/></w:pPr>${pageField}</w:p>`
  const headParts = []
  const headerP = (jcNum) => {
    let inner = ''
    if (headerText) inner += `<w:p><w:pPr><w:bidi/><w:jc w:val="center"/>${pg.headerRule ? '<w:pBdr><w:bottom w:val="single" w:sz="4" w:space="1" w:color="817965"/></w:pBdr>' : ''}</w:pPr>${textRun(headerText, [], { size: 10 })}</w:p>`
    if (numTop) inner += numPara(jcNum)
    return inner || '<w:p/>'
  }
  const footerP = (jcNum) => (hasNum && !numTop) ? numPara(jcNum) : '<w:p/>'
  const even = numOuter && pg.mirror
  if (headerText || numTop) { headParts.push(['header1.xml', 'header', hfPart('hdr', headerP(numOuter ? 'end' : 'center')), 'default']); if (even) headParts.push(['header2.xml', 'header', hfPart('hdr', headerP('start')), 'even']) }
  if (hasNum && !numTop) { headParts.push(['footer1.xml', 'footer', hfPart('ftr', footerP(numOuter ? 'end' : 'center')), 'default']); if (even) headParts.push(['footer2.xml', 'footer', hfPart('ftr', footerP('start')), 'even']) }
  const hfRefs = headParts.map(([f, kind, , type], i) => `<w:${kind}Reference w:type="${type}" r:id="rIdHF${i + 1}"/>`).join('')
  const sect = `<w:sectPr>${hfRefs}<w:footnotePr><w:numFmt w:val="${fnFmt}"/></w:footnotePr><w:endnotePr><w:numFmt w:val="${enFmt}"/></w:endnotePr><w:pgSz w:w="${tw(pg.w)}" w:h="${tw(pg.h)}"${pg.w > pg.h ? ' w:orient="landscape"' : ''}/><w:pgMar w:top="${tw(pg.top)}" w:right="${tw(pg.inner)}" w:bottom="${tw(pg.bottom)}" w:left="${tw(pg.outer)}" w:header="${tw(Math.max(4, pg.top - (pg.headerGap ?? pg.top / 2)))}" w:footer="${tw(Math.max(4, pg.footerGap ?? pg.bottom / 2))}" w:gutter="${tw(pg.gutter || 0)}"/><w:pgNumType w:fmt="${pnFmt}" w:start="${pg.firstPage || 1}"/>${doc.firstChild?.type.name === 'title_page' ? '<w:titlePg/>' : ''}<w:bidi/></w:sectPr>`
  const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"'
  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${NS}><w:body>${body}${sect}</w:body></w:document>`
  let fnXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:footnotes ${NS}><w:footnote w:type="separator" w:id="-1"><w:p><w:r><w:separator/></w:r></w:p></w:footnote><w:footnote w:type="continuationSeparator" w:id="0"><w:p><w:r><w:continuationSeparator/></w:r></w:p></w:footnote>`
  // הערות שוליים (כולל מקוננות שנוצרו תוך כדי)
  for (let i = 0; i < footnotes.length; i++) {
    const f = footnotes[i]
    const N = P.note || P.body
    fnXml += `<w:footnote w:id="${f.fid}"><w:p><w:pPr><w:pStyle w:val="${noteStyle(f.n.attrs.sys) || 'FootnoteText'}"/><w:bidi/><w:jc w:val="both"/></w:pPr><w:r><w:rPr><w:rStyle w:val="${refStyle(f.n.attrs.sys)}"/><w:rtl/></w:rPr><w:footnoteRef/></w:r>${textRun(' ', [], {})}${inline(f.n, { font: N.font, size: N.size })}</w:p></w:footnote>`
  }
  fnXml += '</w:footnotes>'
  let enXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:endnotes ${NS}><w:endnote w:type="separator" w:id="-1"><w:p><w:r><w:separator/></w:r></w:p></w:endnote><w:endnote w:type="continuationSeparator" w:id="0"><w:p><w:r><w:continuationSeparator/></w:r></w:p></w:endnote>`
  for (let i = 0; i < endnotes.length; i++) {
    const f = endnotes[i], N = P.note || P.body
    enXml += `<w:endnote w:id="${f.eid}"><w:p><w:pPr><w:pStyle w:val="${noteStyle(f.n.attrs.sys) || 'EndnoteText'}"/><w:bidi/><w:jc w:val="both"/></w:pPr><w:r><w:rPr><w:rStyle w:val="${refStyle(f.n.attrs.sys)}"/><w:rtl/></w:rPr><w:endnoteRef/></w:r>${textRun(' ', [], {})}${inline(f.n, { font: N.font, size: N.size })}</w:p></w:endnote>`
  }
  enXml += '</w:endnotes>'
  const body0 = P.body
  const H = meta.styles.heading
  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles ${NS}>
<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="${X(mf(body0.font))}" w:hAnsi="${X(mf(body0.font))}" w:cs="${X(mf(body0.font))}"/><w:sz w:val="${body0.size * 2}"/><w:szCs w:val="${body0.size * 2}"/><w:rtl/><w:lang w:bidi="he-IL"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:bidi/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:pPr><w:widowControl/><w:bidi/><w:jc w:val="both"/></w:pPr></w:style>
${[1, 2, 3, 4].map(l => `<w:style w:type="paragraph" w:styleId="Heading${l}"><w:name w:val="heading ${l}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="240" w:after="120"/><w:jc w:val="${H[l].align === 'right' ? 'start' : 'center'}"/><w:outlineLvl w:val="${l - 1}"/></w:pPr><w:rPr><w:rFonts w:ascii="${X(mf(H[l].font))}" w:hAnsi="${X(mf(H[l].font))}" w:cs="${X(mf(H[l].font))}"/><w:b/><w:bCs/><w:sz w:val="${H[l].size * 2}"/><w:szCs w:val="${H[l].size * 2}"/></w:rPr></w:style>`).join('')}
${sysStyles()}
<w:style w:type="paragraph" w:styleId="Caption"><w:name w:val="caption"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:before="60" w:after="200"/><w:jc w:val="center"/></w:pPr><w:rPr><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="FootnoteText"><w:name w:val="footnote text"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="0"/></w:pPr><w:rPr><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr></w:style>
<w:style w:type="character" w:styleId="FootnoteReference"><w:name w:val="footnote reference"/><w:rPr><w:vertAlign w:val="superscript"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="EndnoteText"><w:name w:val="endnote text"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="0"/></w:pPr><w:rPr><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr></w:style>
<w:style w:type="character" w:styleId="EndnoteReference"><w:name w:val="endnote reference"/><w:rPr><w:vertAlign w:val="superscript"/></w:rPr></w:style>
<w:style w:type="character" w:styleId="Hyperlink"><w:name w:val="Hyperlink"/><w:rPr><w:color w:val="7A4B12"/></w:rPr></w:style>
</w:styles>`
  function sysStyles() {
    return meta.systems.filter(s => ['footnote', 'endnote'].includes(modeOf(s.id))).map(s => {
      const en = modeOf(s.id) === 'endnote', k = sysKey(s.id), col = /^#[0-9a-f]{6}$/i.test(s.color || '') ? s.color.slice(1) : null
      const nm = X('כתביא – ' + s.name)
      return `<w:style w:type="paragraph" w:customStyle="1" w:styleId="KtavyaNote_${k}"><w:name w:val="${nm}"/><w:basedOn w:val="${en ? 'EndnoteText' : 'FootnoteText'}"/><w:qFormat/></w:style>` +
        `<w:style w:type="character" w:customStyle="1" w:styleId="KtavyaRef_${k}"><w:name w:val="${nm} – ציון"/><w:basedOn w:val="${en ? 'EndnoteReference' : 'FootnoteReference'}"/><w:rPr>${col ? `<w:color w:val="${col}"/>` : ''}</w:rPr></w:style>`
    }).join('')
  }
  // 2.7: הגדרות החיבור (מערכות, סגנונות, עימוד) נשמרות בחלק XML מותאם, ש־Word משמר בשמירה. בייבוא חזרה הן משוחזרות
  const ktMeta = JSON.stringify({ v: 1, systems: meta.systems, styles: meta.styles, layout: meta.layout, layouts: meta.layouts, settings: meta.settings, profiles: meta.profiles, profile: meta.profile, title: meta.title })
  const files = {
    '[Content_Types].xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/footnotes.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footnotes+xml"/><Override PartName="/word/endnotes.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.endnotes+xml"/><Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/customXml/itemProps1.xml" ContentType="application/vnd.openxmlformats-officedocument.customXmlProperties+xml"/>${[...new Set(media.map(m => m.ext))].map(e => `<Default Extension="${e}" ContentType="image/${e === 'jpg' ? 'jpeg' : e}"/>`).join('')}${absIds.size ? '<Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/>' : ''}${headParts.map(([f, kind]) => `<Override PartName="/word/${f}" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.${kind}+xml"/>`).join('')}</Types>`,
    '_rels/.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`,
    'word/_rels/document.xml.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footnotes" Target="footnotes.xml"/><Relationship Id="rIdEn" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/endnotes" Target="endnotes.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/><Relationship Id="rIdKt" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/customXml" Target="../customXml/item1.xml"/>${absIds.size ? '<Relationship Id="rIdNum" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/>' : ''}${media.map(m => `<Relationship Id="${m.rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${m.name}"/>`).join('')}${headParts.map(([f, kind], i) => `<Relationship Id="rIdHF${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${kind}" Target="${f}"/>`).join('')}</Relationships>`,
    'word/document.xml': documentXml,
    'word/styles.xml': stylesXml,
    'word/footnotes.xml': fnXml,
    'word/endnotes.xml': enXml,
    'word/settings.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:settings ${NS}><w:footnotePr><w:footnote w:id="-1"/><w:footnote w:id="0"/></w:footnotePr><w:endnotePr><w:endnote w:id="-1"/><w:endnote w:id="0"/></w:endnotePr>${pg.mirror ? '<w:mirrorMargins/>' : ''}${even ? '<w:evenAndOddHeaders/>' : ''}<w:themeFontLang w:bidi="he-IL"/></w:settings>`,
    'docProps/core.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${X(meta.title)}</dc:title><dc:creator>כתביא</dc:creator></cp:coreProperties>`,
  }
  files['customXml/item1.xml'] = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><ktavya xmlns="${KTAVYA_NS}" version="1">${X(ktMeta)}</ktavya>`
  files['customXml/itemProps1.xml'] = `<?xml version="1.0" encoding="UTF-8" standalone="no"?><ds:datastoreItem ds:itemID="{6B1D2C3A-7E4F-4A5B-9C8D-1E2F3A4B5C6D}" xmlns:ds="http://schemas.openxmlformats.org/officeDocument/2006/customXml"><ds:schemaRefs><ds:schemaRef ds:uri="${KTAVYA_NS}"/></ds:schemaRefs></ds:datastoreItem>`
  files['customXml/_rels/item1.xml.rels'] = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/customXmlProps" Target="itemProps1.xml"/></Relationships>`
  const z = {}
  for (const [f, , xml] of headParts) files['word/' + f] = xml
  if (absIds.size) files['word/numbering.xml'] = numberingXml()
  for (const [k, v] of Object.entries(files)) z[k] = strToU8(v)
  for (const m of media) z['word/media/' + m.name] = m.bytes
  const report = groups.filter(g => g.ids.length).map(g => `${g.sys.name}: ${g.ids.length} הערות – ${{ end: 'סדרה בסוף החיבור עם קישורים דו-כיווניים', footnote: 'הערות שוליים של Word', endnote: 'הערות סיום של Word', inline: 'משולב בגוף בסוגריים', omit: 'הושמט' }[modeOf(g.sys.id)]}`)
  return { blob: new Blob([zipSync(z)], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }), report }
}

// ציון ביאור בייצוא לפי מיקום הציון של המערכת
function markRunProps(sys) {
  const m = markPlacement(sys)
  return { sup: m.pos === 'super', sub: m.pos === 'sub', raisePt: m.pos === 'half' ? 3 : 0, bold: m.weight === 700, color: sys.markColor === 'system' ? String(sys.color || '#7A4B12').replace('#', '') : '7A4B12' }
}
