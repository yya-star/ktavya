// ייצוא: HTML, טקסט, Markdown, Word (DOCX)
import { zipSync, strToU8 } from 'fflate'
import { DOMSerializer } from 'prosemirror-model'
import { schema } from './schema.js'
import { computeNumbering, listLabels } from './editor/plugins.js'
import { docCSS } from './docstyles.js'
import { escapeHtml, gematria } from './util.js'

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
    else if (t === 'divider') out.push(md ? '\n***\n' : '❦')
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
    else if (t === 'blockquote') n.forEach(c => block(c, depth))
    else if (t === 'image') out.push('[תמונה]')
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
const X = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export function exportDOCX(doc, meta, opts = {}) {
  const mode = opts.modes || {} // sysId -> end | footnote | inline | omit
  const { num, byId, groups } = notesBySystem(doc, meta)
  const modeOf = sid => { if (mode[sid]) return mode[sid]; const r = (meta.systems.find(s => s.id === sid) || {}).role; return r === 'foot' ? 'footnote' : r === 'side' ? 'inline' : 'end' }
  let bm = 1
  const footnotes = []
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
      if (t === 'spaced') r.push('<w:spacing w:val="40"/>')
      if (t === 'rashi' || t === 'inline_note') { font = meta.styles.chars.rashi.font || font; size = (size || 12) * 0.85 }
      if (t === 'source') size = (size || 12) * 0.85
    }
    if (extra.bold) r.push('<w:b/><w:bCs/>')
    if (extra.sup) r.push('<w:vertAlign w:val="superscript"/>')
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
      return `<w:r><w:rPr><w:rStyle w:val="FootnoteReference"/><w:rtl/></w:rPr><w:footnoteReference w:id="${fid}"/></w:r>`
    }
    const b = bm++
    const lab = l ? (l.mark || '*') : '*'
    return `<w:bookmarkStart w:id="${b}" w:name="r_${X(id)}"/><w:hyperlink w:anchor="n_${X(id)}"><w:r>${rPr([], { sup: !!(meta.systems.find(s => s.id === n.attrs.sys) || {}).raise, bold: true, color: '7A4B12' })}<w:t xml:space="preserve">${X(lab)}</w:t></w:r></w:hyperlink><w:bookmarkEnd w:id="${b}"/>`
  }
  function pPr(node, opts2 = {}) {
    const a = node.attrs || {}
    const st = node.type.name === 'paragraph' ? (P[a.style || meta.settings.defaultStyle] || P.body) : null
    const align = a.align || (st && st.align) || (node.type.name === 'heading' ? (meta.styles.heading[a.level] || {}).align : 'both')
    const jc = { justify: 'both', right: 'right', left: 'left', center: 'center', both: 'both' }[align] || 'both'
    const r = []
    if (opts2.style) r.push(`<w:pStyle w:val="${opts2.style}"/>`)
    if (a.keepNext || node.type.name === 'heading') r.push('<w:keepNext/>')
    r.push('<w:bidi/>')
    const sa = a.spaceAfter != null ? a.spaceAfter : st ? st.spaceAfter : 6
    const lh = a.lineHeight || (st && st.lh) || 1.3
    r.push(`<w:spacing w:before="${Math.round((a.spaceBefore || 0) * 20)}" w:after="${Math.round(sa * 20)}" w:line="${Math.round(lh * 200)}" w:lineRule="auto"/>`)
    const ind = (a.indent || (st && st.indent) || 0) + (opts2.indent || 0)
    if (ind || a.firstIndent) r.push(`<w:ind w:start="${Math.round(ind * 240)}"${a.firstIndent ? ` w:firstLine="${Math.round(a.firstIndent * 240)}"` : ''}/>`)
    r.push(`<w:jc w:val="${jc === 'right' ? 'start' : jc === 'left' ? 'end' : jc}"/>`)
    const font = a.font || (st && st.font)
    const size = a.size || (st && st.size)
    r.push(rPr([], { font, size }))
    return '<w:pPr>' + r.join('') + '</w:pPr>'
  }
  function para(node, extraInd = 0, prefix = '') {
    const st = P[node.attrs.style || meta.settings.defaultStyle] || P.body
    const lead = node.attrs.lead != null ? node.attrs.lead : st.lead
    let leadTo = 0
    if (lead) {
      let words = 0, pos = 0
      node.forEach(c => { if (words >= lead) return; if (c.isText) { const m = c.text.match(/\S+\s*/g) || []; let k = 0; for (const w of m) { if (words >= lead) break; k += w.length; words++ } leadTo = pos + k } pos += c.nodeSize })
    }
    const font = node.attrs.font || st.font, size = node.attrs.size || st.size
    return `<w:p>${pPr(node, { indent: extraInd })}${prefix ? textRun(prefix + ' ', [], { font, size, bold: true }) : ''}${inline(node, { font, size }, leadTo)}</w:p>`
  }
  function block(n, depth = 0) {
    const t = n.type.name
    if (t === 'paragraph') return para(n, depth * 1.5)
    if (t === 'heading') {
      const h = meta.styles.heading[n.attrs.level] || {}
      const pre = num.heads.get(n.attrs.id)
      return `<w:p>${pPr(n, { style: 'Heading' + n.attrs.level })}${pre ? textRun(pre + ' ', [], { font: h.font, size: h.size, bold: true }) : ''}${inline(n, { font: h.font, size: h.size, bold: true })}</w:p>`
    }
    if (t === 'ordered_list' || t === 'bullet_list') {
      let s = ''
      n.forEach(item => {
        const lab = ll[liIdx++]
        item.forEach((c, o, i) => { s += (i === 0 && c.type.name === 'paragraph') ? para(c, depth * 1.5 + 1.5, lab ? lab.label : '•') : block(c, depth + 1) })
      })
      return s
    }
    if (t === 'blockquote') { let s = ''; n.forEach(c => { s += block(c, depth + 1) }); return s }
    if (t === 'page_break') return '<w:p><w:r><w:br w:type="page"/></w:r></w:p>'
    if (t === 'divider') return `<w:p><w:pPr><w:bidi/><w:jc w:val="center"/></w:pPr>${textRun(n.attrs.kind === 'stars' ? '✻   ✻   ✻' : '❦', [], {})}</w:p>`
    if (t === 'toc') return `<w:p><w:pPr><w:bidi/></w:pPr><w:fldSimple w:instr=" TOC \\o &quot;1-3&quot; \\h "><w:r><w:t>תוכן עניינים – יש לעדכן בוורד (F9)</w:t></w:r></w:fldSimple></w:p>`
    if (t === 'image') return `<w:p><w:pPr><w:bidi/><w:jc w:val="center"/></w:pPr>${textRun('[תמונה]', [], {})}</w:p>`
    if (t === 'table') {
      let s = '<w:tbl><w:tblPr><w:bidiVisual/><w:tblW w:w="5000" w:type="pct"/><w:tblBorders>' + ['top', 'start', 'bottom', 'end', 'insideH', 'insideV'].map(b => `<w:${b} w:val="single" w:sz="4" w:color="888888"/>`).join('') + '</w:tblBorders></w:tblPr>'
      n.forEach(r => { s += '<w:tr>'; r.forEach(c => { s += '<w:tc><w:tcPr/>'; let inner = ''; c.forEach(p => { inner += block(p) }); s += (inner || '<w:p/>') + '</w:tc>' }); s += '</w:tr>' })
      return s + '</w:tbl>'
    }
    return ''
  }
  let body = ''
  doc.forEach(n => { body += block(n) })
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
  const pg = meta.layout.page
  const tw = mm => Math.round(mm / 25.4 * 1440)
  const sect = `<w:sectPr><w:footnotePr><w:numFmt w:val="decimal"/></w:footnotePr><w:pgSz w:w="${tw(pg.w)}" w:h="${tw(pg.h)}"/><w:pgMar w:top="${tw(pg.top)}" w:right="${tw(pg.inner)}" w:bottom="${tw(pg.bottom)}" w:left="${tw(pg.outer)}" w:header="708" w:footer="708" w:gutter="0"/><w:bidi/></w:sectPr>`
  const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"'
  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${NS}><w:body>${body}${sect}</w:body></w:document>`
  let fnXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:footnotes ${NS}><w:footnote w:type="separator" w:id="-1"><w:p><w:r><w:separator/></w:r></w:p></w:footnote><w:footnote w:type="continuationSeparator" w:id="0"><w:p><w:r><w:continuationSeparator/></w:r></w:p></w:footnote>`
  // הערות שוליים (כולל מקוננות שנוצרו תוך כדי)
  for (let i = 0; i < footnotes.length; i++) {
    const f = footnotes[i]
    const N = P.note || P.body
    fnXml += `<w:footnote w:id="${f.fid}"><w:p><w:pPr><w:pStyle w:val="FootnoteText"/><w:bidi/><w:jc w:val="both"/></w:pPr><w:r><w:rPr><w:rStyle w:val="FootnoteReference"/><w:rtl/></w:rPr><w:footnoteRef/></w:r>${textRun(' ', [], {})}${inline(f.n, { font: N.font, size: N.size })}</w:p></w:footnote>`
  }
  fnXml += '</w:footnotes>'
  const body0 = P.body
  const H = meta.styles.heading
  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles ${NS}>
<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="${X(mf(body0.font))}" w:hAnsi="${X(mf(body0.font))}" w:cs="${X(mf(body0.font))}"/><w:sz w:val="${body0.size * 2}"/><w:szCs w:val="${body0.size * 2}"/><w:rtl/><w:lang w:bidi="he-IL"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:bidi/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:pPr><w:bidi/><w:jc w:val="both"/></w:pPr></w:style>
${[1, 2, 3, 4].map(l => `<w:style w:type="paragraph" w:styleId="Heading${l}"><w:name w:val="heading ${l}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="240" w:after="120"/><w:jc w:val="${H[l].align === 'right' ? 'start' : 'center'}"/><w:outlineLvl w:val="${l - 1}"/></w:pPr><w:rPr><w:rFonts w:ascii="${X(mf(H[l].font))}" w:hAnsi="${X(mf(H[l].font))}" w:cs="${X(mf(H[l].font))}"/><w:b/><w:bCs/><w:sz w:val="${H[l].size * 2}"/><w:szCs w:val="${H[l].size * 2}"/></w:rPr></w:style>`).join('')}
<w:style w:type="paragraph" w:styleId="FootnoteText"><w:name w:val="footnote text"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="0"/></w:pPr><w:rPr><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr></w:style>
<w:style w:type="character" w:styleId="FootnoteReference"><w:name w:val="footnote reference"/><w:rPr><w:vertAlign w:val="superscript"/></w:rPr></w:style>
<w:style w:type="character" w:styleId="Hyperlink"><w:name w:val="Hyperlink"/><w:rPr><w:color w:val="7A4B12"/></w:rPr></w:style>
</w:styles>`
  const files = {
    '[Content_Types].xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/footnotes.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footnotes+xml"/><Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`,
    '_rels/.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`,
    'word/_rels/document.xml.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footnotes" Target="footnotes.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/></Relationships>`,
    'word/document.xml': documentXml,
    'word/styles.xml': stylesXml,
    'word/footnotes.xml': fnXml,
    'word/settings.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:settings ${NS}><w:footnotePr><w:footnote w:id="-1"/><w:footnote w:id="0"/></w:footnotePr><w:themeFontLang w:bidi="he-IL"/></w:settings>`,
    'docProps/core.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${X(meta.title)}</dc:title><dc:creator>כתב יד</dc:creator></cp:coreProperties>`,
  }
  const z = {}
  for (const [k, v] of Object.entries(files)) z[k] = strToU8(v)
  const report = groups.filter(g => g.ids.length).map(g => `${g.sys.name}: ${g.ids.length} הערות – ${{ end: 'סדרה בסוף החיבור עם קישורים דו-כיווניים', footnote: 'הערות שוליים של Word', inline: 'משולב בגוף בסוגריים', omit: 'הושמט' }[modeOf(g.sys.id)]}`)
  return { blob: new Blob([zipSync(z)], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }), report }
}
