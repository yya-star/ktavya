// 2.10: מצב תאימות Word.
// מסמך Word נפתח במראה שלו (סגנונות, מספור, מידות עמוד), נערך בתצוגת דפים, ונשמר חזרה ל־‎.docx.
// בשמירה החבילה המקורית נשמרת כמו שהיא (סגנונות, כותרות, ערכת נושא, הגדרות), ופסקה שלא נערכה נכתבת בדיוק כמו במקור.
import { writeObject } from './wordobjects.js'
import { Plugin, EditorState } from 'prosemirror-state'
import { zipSync, strToU8 } from 'fflate'
import { numberingAdditions, patchNumbering } from './wordlists.js'
import { zipParts } from '../io/docx.js'
import { app } from '../ctx.js'
import { gematria } from '../util.js'
import { dividerText, NEW_LOOKS } from '../doc/dividers.js'
const escXmlDv = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
import { cssFont } from '../doc/schema.js'
import { nodeSig, attrSig } from './wordimport.js'
import { newDocMeta, templateLayout, defaultStyles } from '../doc/model.js'

// ---------- פקודות שאינן זמינות במסמך Word (אין להן מקבילה ב־Word) ----------
export const WORD_OFF = new Set([
  'note_nested', 'standard_page', 'view_pages', 'view_split', 'view_notes', 'pages_panel', 'write_flow', 'layout_settings', 'layout_trial', 'systems_settings', 'notes_form', 'chapter_tpl',
  'print_press', 'proof_review', 'fill_page', 'title_page', 'toc', 'side_heading', 'pw_titles', 'heading_gallery', 'heading_nonum',
  'pl_break', 'pl_lock', 'pl_unlock', 'pl_nudge', 'pl_unnudge', 'pl_tighter', 'pl_looser', 'pl_track0', 'pl_fit_less', 'pl_fit_more', 'pl_clear', 'pl_clear_all', 'pl_keep', 'pl_keepnext',
  'indent2', 'last_center', 'lead_more', 'lead_less', 'lead_until', 'dropcap', 'brackets', 'style_by_word',
  'style_body', 'style_dibur', 'style_seif', 'style_source', 'style_summary',
  'mark_dibur', 'mark_source', 'mark_quote', 'mark_spaced', 'mark_rashi', 'mark_inline_note',
  'export_docx', 'image_wrap',
])
export const WORD_SYSTEMS = new Set(['s4', 's5'])
export const isWordTab = (tab = app.tab) => !!tab?.meta?.word

// ---------- מטא של מסמך Word ----------
export function wordMeta(name, result) {
  const W = result.word
  const meta = newDocMeta(name)
  meta.layout = templateLayout('regular', meta.systems)
  if (result.page) Object.assign(meta.layout.page, result.page)
  Object.assign(meta.layout.page, { header: false, pageNum: 'none' })
  const base = defaultStyles()
  const para = { ...W.styles }
  para.note = W.noteStyle ? { ...W.noteStyle, name: 'הערת שוליים' } : base.para.note
  if (!W.defaultPara || !para[W.defaultPara]) para.body = base.para.body
  meta.styles.para = para
  for (const lv of [1, 2, 3, 4]) meta.styles.heading[lv] = { ...meta.styles.heading[lv], deco: 'plain', num: 'none', align: 'right' }
  meta.styles.wchars = W.chars
  meta.settings.defaultStyle = W.defaultPara && para[W.defaultPara] ? W.defaultPara : 'body'
  Object.assign(meta.settings, { pwSep: 'short', pwTitles: false })
  meta.wnum = { abs: W.num.abs, nums: W.num.nums, styleNum: W.styleNum }
  meta.word = { v: 1 }
  return meta
}

// החבילה המקורית ונתוני ההשוואה – נשמרים עם הטיוטה (לא בתוך meta, כדי שצעדי ביטול של הגדרות יישארו קלים)
export function wordPackage(bytes, W) {
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000))
  return { b64: btoa(bin), orig: W.orig, objects: W.objects || {}, boxTexts: W.boxTexts || {}, notes: W.notes, tables: W.tables, footText: W.footText, footRef: W.footRef, endText: W.endText, endRef: W.endRef }
}

// ---------- מספור Word ----------
const LETTERS = 'אבגדהוזחטיכלמנסעפצקרשת'
function fmtNum(fmt, n) {
  switch (fmt) {
    case 'hebrew1': return gematria(n)
    case 'hebrew2': return LETTERS[(n - 1) % 22].repeat(Math.floor((n - 1) / 22) + 1)
    case 'lowerLetter': return String.fromCharCode(97 + (n - 1) % 26).repeat(Math.floor((n - 1) / 26) + 1)
    case 'upperLetter': return String.fromCharCode(65 + (n - 1) % 26).repeat(Math.floor((n - 1) / 26) + 1)
    case 'lowerRoman': return roman(n).toLowerCase()
    case 'upperRoman': return roman(n)
    case 'decimalZero': return n < 10 ? '0' + n : String(n)
    case 'bullet': case 'none': return ''
    default: return String(n)
  }
}
function roman(n) {
  let s = ''
  for (const [v, r] of [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]) while (n >= v) { s += r; n -= v }
  return s
}
export function computeLabels(doc, meta) {
  const wn = meta.wnum
  const out = []
  if (!wn) return out
  const counters = {}, seen = new Set()
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true
    const eff = node.attrs.wnum || wn.styleNum?.[node.attrs.style || meta.settings.defaultStyle] || null
    let wl = null
    if (eff && eff !== '0') {
      const [numId, l] = eff.split(':'), ilvl = +l || 0
      const num = wn.nums[numId], lv = num && wn.abs[num.abs]
      const lvl = lv?.[ilvl]
      if (lvl) {
        const key = num.starts && Object.keys(num.starts).length ? 'n' + numId : 'a' + num.abs
        const cnt = counters[key] || (counters[key] = [])
        if (num.starts?.[ilvl] != null && !seen.has(numId + ':' + ilvl)) cnt[ilvl] = num.starts[ilvl] - 1
        seen.add(numId + ':' + ilvl)
        cnt[ilvl] = (cnt[ilvl] ?? ((lvl.start ?? 1) - 1)) + 1
        for (let d = ilvl + 1; d < 9; d++) if (lv[d] && lv[d].restart !== '0') cnt[d] = undefined
        const label = lvl.fmt === 'bullet' ? lvl.text : lvl.text.replace(/%(\d)/g, (m, d) => {
          const k = +d - 1, L = lv[k] || lvl
          return fmtNum(lvl.legal && k < ilvl ? 'decimal' : L.fmt, cnt[k] ?? (L.start ?? 1))
        })
        wl = numId + ':' + ilvl + '|' + label.replace(/\|/g, '/') + '|' + (label ? lvl.suff || 'tab' : 'nothing')
      }
    }
    if (node.attrs.wl !== wl) out.push([pos, node, wl])
    return false
  })
  return out
}
// תוויות המספור נשמרות במאפיין wl של הפסקה, כך שגם העימוד, ההדפסה והייצוא רואים אותן
export function labelDoc(doc, meta) {
  const ch = computeLabels(doc, meta)
  if (!ch.length) return doc
  const tr = EditorState.create({ doc }).tr
  for (const [pos, node, wl] of ch) tr.setNodeMarkup(pos, null, { ...node.attrs, wl })
  return tr.doc
}
export function wordNumPlugin() {
  return new Plugin({
    appendTransaction(trs, old, state) {
      const meta = app.meta
      if (!meta?.wnum || !trs.some(t => t.docChanged || t.getMeta('metaChanged'))) return null
      let ch
      try { ch = computeLabels(state.doc, meta) } catch (e) { app.logError?.(e, 'wordnum'); return null }
      if (!ch.length) return null
      const tr = state.tr
      for (const [pos, node, wl] of ch) tr.setNodeMarkup(pos, null, { ...node.attrs, wl })
      return tr.setMeta('addToHistory', false)
    },
  })
}

// ---------- CSS ----------
export function wordCSS(meta, scope) {
  const out = []
  const P = meta.styles.para
  for (const [id, st] of Object.entries(P)) {
    if (!st.word) continue
    const sel = `${scope} :is(p,h1,h2,h3,h4).st-${id}`
    const r = [`font-family:${cssFont(st.font)}, "Noto Serif Hebrew", serif`, `font-size:${st.size}pt`, st.lineExact ? `line-height:${st.lineExact}pt` : `line-height:calc(${st.size}pt * var(--lhm, ${st.lh}))`,
      `text-align:${st.align || 'justify'}`, `margin:${st.spaceBefore || 0}pt 0 ${st.spaceAfter || 0}pt 0`, `font-weight:${st.bold ? 700 : 400}`, `font-style:${st.italic ? 'italic' : 'normal'}`]
    if (st.indent) r.push(`margin-inline-start:${st.indent}em`)
    if (st.indentEnd) r.push(`margin-inline-end:${st.indentEnd}em`)
    r.push(`text-indent:${st.firstIndent || 0}em`)
    if (st.underline) r.push('text-decoration:underline')
    if (st.color) r.push(`color:${st.color}`)
    if (st.bg) r.push(`background:${st.bg}`)
    if (st.border) for (const [side, b] of Object.entries(st.border)) r.push(`border-${side}:${b.w}pt ${b.style} ${b.color}`, `padding-${side}:${b.space}pt`)
    if (st.runBox) {
      if (st.runBox.bg && !st.bg) r.push(`background:${st.runBox.bg}`)
      if (st.runBox.box) r.push('outline:.75pt solid currentColor', 'outline-offset:1pt')
      if (st.align === 'center') r.push('width:fit-content', 'margin-inline:auto', 'padding-inline:4pt')
    }
    out.push(`${sel}{${r.join(';')}}`)
    if (st.ctx) out.push(`${scope} .st-${id} + .st-${id}{margin-top:0}`, `${scope} .st-${id}:has(+ .st-${id}){margin-bottom:0}`)
  }
  for (const [id, c] of Object.entries(meta.styles.wchars || {})) {
    const r = []
    if (c.font) r.push(`font-family:${cssFont(c.font)}, "Noto Serif Hebrew", serif`)
    if (c.size) r.push(`font-size:${c.size}pt`)
    if (c.bold != null) r.push(`font-weight:${c.bold ? 700 : 400}`)
    if (c.italic != null) r.push(`font-style:${c.italic ? 'italic' : 'normal'}`)
    if (c.underline != null) r.push(`text-decoration:${c.underline ? 'underline' : 'none'}`)
    if (c.color) r.push(`color:${c.color}`)
    if (c.va === 'superscript' || c.va === 'subscript') r.push(`vertical-align:${c.va === 'superscript' ? 'super' : 'sub'}`, 'font-size:.75em')
    if (c.bg) r.push(`background:${c.bg}`)
    if (c.box) r.push('outline:.75pt solid currentColor')
    out.push(`${scope} .wc-${id}{${r.join(';')}}`)
  }
  const wn = meta.wnum
  if (wn) {
    for (const [numId, num] of Object.entries(wn.nums)) {
      const lv = wn.abs[num.abs]; if (!lv) continue
      for (const [ilvl, L] of Object.entries(lv)) {
        const sel = `${scope} :is(p,h1,h2,h3,h4)[data-wn="${numId}:${ilvl}"]`
        const start = (L.ind.start || 0) / 20, hang = (L.ind.hang || 0) / 20, first = (L.ind.first || 0) / 20
        const r = [`margin-inline-start:${start}pt`, `text-indent:${hang ? -hang : first}pt`]
        out.push(`${sel}{${r.join(';')}}`)
        const b = [`content:attr(data-wl)`, 'text-indent:0', 'white-space:pre']
        if (hang && L.suff !== 'space' && L.suff !== 'nothing') b.push('display:inline-block', `min-width:${hang}pt`)
        if (L.bold != null) b.push(`font-weight:${L.bold ? 700 : 400}`)
        if (L.font) b.push(`font-family:${cssFont(L.font)}, "Noto Serif Hebrew", serif`)
        if (L.size) b.push(`font-size:${L.size}pt`)
        out.push(`${sel}[data-wl]::before{${b.join(';')}}`)
      }
    }
  }
  return out.join('\n')
}

// ---------- שמירה ל־‎.docx ----------
const X = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const HL_BACK = { '#fff2a8': 'yellow', '#c8f0c0': 'green', '#c4eef5': 'cyan', '#f5c8ef': 'magenta', '#c9d8ff': 'blue', '#ffc9c9': 'red', '#efe0a0': 'darkYellow', '#e6e6e6': 'lightGray', '#cfcfcf': 'darkGray' }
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
  let depth = 0, mm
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
  const files = {}
  for (const name of read.names()) if (!name.endsWith('/')) files[name] = await read(name, true)
  const dec = new TextDecoder()
  const text = name => files[name] ? dec.decode(files[name]) : null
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

  // הערות שוליים וסיום: חלקים קיימים, מזהה פנוי הבא
  const noteParts = {}
  for (const kind of ['footnote', 'endnote']) {
    const x = text(`word/${kind}s.xml`)
    const items = new Map()
    let max = 0, headX = null, tailX = null
    if (x) {
      const first = x.search(new RegExp(`<w:${kind}\\b`))
      const close = x.lastIndexOf(`</w:${kind}s>`)
      headX = first >= 0 ? x.slice(0, first) : x.slice(0, close)
      tailX = x.slice(close)
      const re = new RegExp(`<w:${kind}\\b[^>]*?(?:/>|>[\\s\\S]*?</w:${kind}>)`, 'g')
      for (const m of x.matchAll(re)) {
        const id = /\bw:id="(-?\d+)"/.exec(m[0])?.[1]
        if (id != null) { items.set(id, m[0]); max = Math.max(max, +id) }
      }
    }
    noteParts[kind] = { items, next: max + 1, added: [], headX, tailX }
  }

  const sysKind = sid => (meta.systems.find(s => s.id === sid)?.role === 'end' ? 'endnote' : 'footnote')
  function rPr(marks, txt) {
    const r = { rStyle: '', rFonts: '', b: '', i: '', strike: '', color: '', sz: '', highlight: '', u: '', vertAlign: '', rtl: '' }
    for (const m of marks) {
      const t = m.type.name
      if (t === 'wchar') { const w = styles.wchars?.[m.attrs.id]?.word; if (w) r.rStyle = `<w:rStyle w:val="${X(w)}"/>` }
      else if (t === 'font') r.rFonts = `<w:rFonts w:ascii="${X(m.attrs.family)}" w:hAnsi="${X(m.attrs.family)}" w:cs="${X(m.attrs.family)}"/>`
      else if (t === 'bold' || t === 'dibur') r.b = '<w:b/><w:bCs/>'
      else if (t === 'italic') r.i = '<w:i/><w:iCs/>'
      else if (t === 'strike') r.strike = '<w:strike/>'
      else if (t === 'color') r.color = `<w:color w:val="${String(m.attrs.color).replace('#', '')}"/>`
      else if (t === 'size') r.sz = `<w:sz w:val="${Math.round(m.attrs.pt * 2)}"/><w:szCs w:val="${Math.round(m.attrs.pt * 2)}"/>`
      else if (t === 'highlight') r.highlight = `<w:highlight w:val="${HL_BACK[m.attrs.color] || 'yellow'}"/>`
      else if (t === 'underline') r.u = '<w:u w:val="single"/>'
      else if (t === 'sup') r.vertAlign = '<w:vertAlign w:val="superscript"/>'
      else if (t === 'sub') r.vertAlign = '<w:vertAlign w:val="subscript"/>'
    }
    if (/[֐-׿]/.test(txt) || !/[A-Za-z]/.test(txt)) r.rtl = '<w:rtl/>'
    const s = Object.values(r).join('')
    return s ? `<w:rPr>${s}</w:rPr>` : ''
  }
  const textRuns = (t, marks) => t.split('\t').map((part, i) => (i ? `<w:r>${rPr(marks, part)}<w:tab/></w:r>` : '') + (part ? `<w:r>${rPr(marks, part)}<w:t xml:space="preserve">${X(part)}</w:t></w:r>` : '')).join('')
  function runs(node) {
    let s = ''
    node.forEach(c => {
      if (c.isText) s += textRuns(c.text, c.marks)
      else if (c.type.name === 'hard_break') s += '<w:r><w:br/></w:r>'
      else if (c.type.name === 'word_object') {
        const raw = P.objects?.[c.attrs.key]
        if (!raw) throw new Error('חסר האובייקט המקורי של Word. השמירה נעצרה כדי לשמור על תוכן הקובץ הקיים.')
        s += writeObject(raw,c,P.boxTexts?.[c.attrs.key],documentElement)
      }
      else if (c.type.name === 'note') s += noteRun(c)
    })
    return s
  }
  function noteRun(n) {
    const o = P.notes?.[n.attrs.id]
    if (o && o[0] === nodeSig(n)) return o[1]
    const kind = sysKind(n.attrs.sys), part = noteParts[kind]
    const id = part.next++
    const ref = kind === 'endnote' ? P.endRef : P.footRef, txtStyle = kind === 'endnote' ? P.endText : P.footText
    const refPr = `<w:rPr>${ref ? `<w:rStyle w:val="${X(ref)}"/>` : '<w:vertAlign w:val="superscript"/>'}<w:rtl/></w:rPr>`
    const pp = `<w:pPr>${txtStyle ? `<w:pStyle w:val="${X(txtStyle)}"/>` : ''}<w:bidi/></w:pPr>`
    const paras = [[]]
    n.forEach(k => k.type.name === 'hard_break' ? paras.push([]) : paras.at(-1).push(k))
    const body = paras.map((ks, i) => `<w:p>${pp}${i === 0 ? `<w:r>${refPr}<w:${kind}Ref/></w:r><w:r><w:t xml:space="preserve"> </w:t></w:r>` : ''}${ks.map(k => k.isText ? textRuns(k.text, k.marks) : '').join('')}</w:p>`).join('')
    part.added.push(`<w:${kind} w:id="${id}">${body}</w:${kind}>`)
    report.newNotes++
    return `<w:r>${refPr}<w:${kind}Reference w:id="${id}"/></w:r>`
  }
  const pageW = meta.layout.page
  function pPr(n) {
    const a = n.attrs, r = []
    const st = a.style ? styles.para[a.style] : null
    if (st?.word) r.push(`<w:pStyle w:val="${X(st.word)}"/>`)
    if (a.keepNext) r.push('<w:keepNext/>')
    if (a.keepTogether) r.push('<w:keepLines/>')
    if (a.breakBefore === 'page') r.push('<w:pageBreakBefore/>')
    if (a.wnum) { const [id, l] = a.wnum === '0' ? ['0', '0'] : a.wnum.split(':'); r.push(`<w:numPr><w:ilvl w:val="${+l || 0}"/><w:numId w:val="${X(id)}"/></w:numPr>`) }
    const ltr = a.dir === 'ltr'
    r.push(ltr ? '<w:bidi w:val="0"/>' : '<w:bidi/>')
    const sp = []
    if (a.spaceBefore != null) sp.push(`w:before="${Math.round(a.spaceBefore * 20)}"`)
    if (a.spaceAfter != null) sp.push(`w:after="${Math.round(a.spaceAfter * 20)}"`)
    if (a.lineExact) sp.push(`w:line="${Math.round(a.lineExact * 20)}" w:lineRule="exact"`)
    else if (a.lineHeight) sp.push(`w:line="${Math.round(a.lineHeight * 240)}" w:lineRule="auto"`)
    if (sp.length) r.push(`<w:spacing ${sp.join(' ')}/>`)
    const size = a.size || st?.size || 11
    const tw = em => Math.round(em * size * 20)
    if (a.indent != null || a.firstIndent != null) r.push(`<w:ind${a.indent != null ? ` w:left="${tw(a.indent)}"` : ''}${a.firstIndent > 0 ? ` w:firstLine="${tw(a.firstIndent)}"` : a.firstIndent < 0 ? ` w:hanging="${tw(-a.firstIndent)}"` : a.firstIndent === 0 ? ' w:firstLine="0"' : ''}/>`)
    if (a.align) {
      const v = a.align === 'justify' ? 'both' : a.align === 'center' ? 'center' : (a.align === 'right') !== ltr ? 'left' : 'right'
      r.push(`<w:jc w:val="${v}"/>`)
    }
    return `<w:pPr>${r.join('')}</w:pPr>`
  }
  function para(n) {
    const o = P.orig?.[n.attrs.id]
    if (o && o[0] === nodeSig(n)) { report.kept++; return o[1] }
    report.rewritten++
    const ppr = o && o[2] === attrSig(n) ? leadingPPr(o[1]) || pPr(n) : pPr(n)
    return `<w:p>${ppr}${runs(n)}</w:p>`
  }
  // תמונות חדשות
  const rels = []
  const media = []
  function image(n) {
    const o = P.orig?.[n.attrs.id]
    if (o && o[0] === nodeSig(n)) { report.kept++; return o[1] }
    const m = /^data:image\/(png|jpe?g|gif);base64,(.*)$/i.exec(n.attrs.src || '')
    if (!m) return ''
    const ext = m[1].toLowerCase() === 'png' ? 'png' : m[1].toLowerCase() === 'gif' ? 'gif' : 'jpeg'
    const k = media.length + 1
    let nm = `ktavya-image${k}.${ext}`
    while (files['word/media/' + nm]) nm = 'k' + nm
    const bytes = b64u8(m[2])
    media.push(['word/media/' + nm, bytes, ext])
    const rid = 'rIdKtavya' + k
    rels.push(`<Relationship Id="${rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${nm}"/>`)
    const textW = (pageW.w - (pageW.inner || 20) - (pageW.outer || 20)) * 36000
    const cx = Math.round(textW * Math.min(100, Math.max(5, n.attrs.width || 60)) / 100)
    const nat = n.attrs.natW && n.attrs.natH ? n.attrs.natH / n.attrs.natW : 0.75
    const cy = Math.round(cx * nat)
    report.images++
    const id = 9000 + k
    return `<w:p><w:pPr><w:bidi/><w:jc w:val="center"/></w:pPr><w:r><w:drawing><wp:inline xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${id}" name="תמונה ${k}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${id}" name="${nm}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`
  }
  function table(n) {
    const first = n.firstChild?.firstChild?.firstChild
    const sk = first && P.tables?.[first.attrs.id]
    const same = sk && sk.rows.length === n.childCount && sk.rows.every((r, i) => r.cells.length === n.child(i).childCount)
    let cols = 0
    n.forEach(r => { let c = 0; r.forEach(x => { c += x.attrs.colspan || 1 }); cols = Math.max(cols, c) })
    let s = '<w:tbl>' + (same ? sk.pre : `<w:tblPr><w:bidiVisual/><w:tblW w:w="5000" w:type="pct"/><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(b => `<w:${b} w:val="single" w:sz="4" w:space="0" w:color="auto"/>`).join('')}</w:tblBorders></w:tblPr><w:tblGrid>${'<w:gridCol w:w="' + Math.round(9000 / Math.max(1, cols)) + '"/>'.repeat(Math.max(1, cols))}</w:tblGrid>`)
    n.forEach((row, o, ri) => {
      s += '<w:tr>' + (same ? sk.rows[ri].trPr : '')
      row.forEach((cell, o2, ci) => {
        const tcPr = same ? sk.rows[ri].cells[ci] : (cell.attrs.colspan > 1 ? `<w:tcPr><w:gridSpan w:val="${cell.attrs.colspan}"/></w:tcPr>` : '')
        let inner = ''
        cell.forEach(p => { inner += block(p) })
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
    if (t === 'divider') return '<w:p><w:pPr><w:bidi/><w:jc w:val="center"/></w:pPr><w:r><w:t xml:space="preserve">' + escXmlDv(n.attrs.caption || NEW_LOOKS.has(n.attrs.kind) ? dividerText(n) : '❦') + '</w:t></w:r></w:p>'
    let s = ''
    n.forEach(c => { if (c.isBlock) s += c.type.name === 'list_item' ? (() => { let x = ''; c.forEach(k => { x += block(k) }); return x })() : block(c) })
    return s
  }
  let body = ''
  doc.forEach(n => { body += block(n) })
  // מספור ההערות לפי סדר הופעתן במסמך (יש תוכנות שמתאימות הערות לפי הסדר ולא לפי המזהה)
  for (const kind of ['footnote', 'endnote']) {
    const part = noteParts[kind], map = new Map()
    let k = 1
    for (const m of body.matchAll(new RegExp(`<w:${kind}Reference\\b[^>]*?\\bw:id="(-?\\d+)"`, 'g'))) if (!map.has(m[1])) map.set(m[1], String(k++))
    if ([...map].every(([a, b]) => a === b)) continue
    body = body.replace(new RegExp(`(<w:${kind}Reference\\b[^>]*?\\bw:id=")(-?\\d+)"`, 'g'), (m, pre, id) => pre + (map.get(id) ?? id) + '"')
    const items = new Map()
    for (const [id, x] of part.items) if (/\bw:type="/.test(x)) items.set(id, x)
    const all = [...[...part.items].filter(([id, x]) => !/\bw:type="/.test(x)), ...part.added.map(x => [/\bw:id="(-?\d+)"/.exec(x)[1], x])]
    const renum = all.filter(([id]) => map.has(id)).map(([id, x]) => [map.get(id), x.replace(/\bw:id="-?\d+"/, `w:id="${map.get(id)}"`)]).sort((a, b) => a[0] - b[0])
    for (const [id, x] of renum) items.set(id, x)
    part.items = items; part.added = []
  }
  files['word/document.xml'] = strToU8(head + body + sect + tail)

  // חלקי ההערות: נשארות ההפרדות וההערות שיש להן ציון במסמך, ומתווספות החדשות
  const ct = { xml: text('[Content_Types].xml') }
  let docRels = text('word/_rels/document.xml.rels')
  for (const kind of ['footnote', 'endnote']) {
    const part = noteParts[kind]
    const refd = new Set([...body.matchAll(new RegExp(`<w:${kind}Reference\\b[^>]*?\\bw:id="(-?\\d+)"`, 'g'))].map(m => m[1]))
    if (part.headX == null && !part.added.length) continue
    if (part.headX == null) {
      part.headX = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:${kind}s xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:${kind} w:type="separator" w:id="-1"><w:p><w:r><w:separator/></w:r></w:p></w:${kind}><w:${kind} w:type="continuationSeparator" w:id="0"><w:p><w:r><w:continuationSeparator/></w:r></w:p></w:${kind}>`
      part.tailX = `</w:${kind}s>`
      ct.xml = ct.xml.replace('</Types>', `<Override PartName="/word/${kind}s.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.${kind}s+xml"/></Types>`)
      docRels = docRels.replace('</Relationships>', `<Relationship Id="rIdKtavya${kind}s" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${kind}s" Target="${kind}s.xml"/></Relationships>`)
    }
    let x = part.headX
    for (const [id, item] of part.items) if (/\bw:type="/.test(item) || refd.has(id)) x += item
    x += part.added.join('') + part.tailX
    files[`word/${kind}s.xml`] = strToU8(x)
  }
  if (rels.length) docRels = docRels.replace('</Relationships>', rels.join('') + '</Relationships>')
  for (const [path, bytes, ext] of media) {
    files[path] = bytes
    if (!new RegExp(`Extension="${ext === 'jpeg' ? 'jpe?g' : ext}"`, 'i').test(ct.xml)) ct.xml = ct.xml.replace('</Types>', `<Default Extension="${ext}" ContentType="image/${ext}"/></Types>`)
  }
  if (docRels) files['word/_rels/document.xml.rels'] = strToU8(docRels)
  files['[Content_Types].xml'] = strToU8(ct.xml)
  // 2.12: רשימות חדשות (abstractNum/num) ל־numbering.xml
  const nadd = numberingAdditions(meta)
  if (nadd) {
    const had = text('word/numbering.xml')
    files['word/numbering.xml'] = strToU8(patchNumbering(had, nadd))
    if (!had) {
      files['[Content_Types].xml'] = strToU8(ct.xml.replace('</Types>', '<Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/></Types>'))
      const dr = text('word/_rels/document.xml.rels')
      if (dr) files['word/_rels/document.xml.rels'] = strToU8(dr.replace('</Relationships>', '<Relationship Id="rIdKtavyaNumbering" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/></Relationships>'))
    }
  }
  // 2.12: סגנונות שנוצרו בכתביא (סגנון חדש מהפסקה) או שעודכנו לפי פסקה – נכתבים ל־styles.xml
  const stx = text('word/styles.xml')
  if (stx) {
    const nx = patchWordStyles(stx, styles.para)
    if (nx !== stx) files['word/styles.xml'] = strToU8(nx)
  }
  const out = zipSync(files, { level: 6 })
  return { bytes: out, report }
}

// ---------- 2.12: סגנונות חדשים/מעודכנים ל־styles.xml ----------
function stylePropsXml(st) {
  const p = ['<w:bidi/>'], r = []
  if (st.align) p.push(`<w:jc w:val="${st.align === 'justify' ? 'both' : st.align === 'center' ? 'center' : st.align === 'left' ? 'left' : 'right'}"/>`)
  const sp = []
  if (st.spaceBefore != null) sp.push(`w:before="${Math.round(st.spaceBefore * 20)}"`)
  if (st.spaceAfter != null) sp.push(`w:after="${Math.round(st.spaceAfter * 20)}"`)
  if (st.lineExact) sp.push(`w:line="${Math.round(st.lineExact * 20)}" w:lineRule="exact"`)
  else if (st.lh) sp.push(`w:line="${Math.round(st.lh / 1.2 * 240)}" w:lineRule="auto"`)
  if (sp.length) p.push(`<w:spacing ${sp.join(' ')}/>`)
  const size = st.size || 11, tw = em => Math.round(em * size * 20)
  if (st.indent || st.firstIndent) p.push(`<w:ind${st.indent ? ` w:left="${tw(st.indent)}"` : ''}${st.firstIndent > 0 ? ` w:firstLine="${tw(st.firstIndent)}"` : st.firstIndent < 0 ? ` w:hanging="${tw(-st.firstIndent)}"` : ''}/>`)
  if (st.font) r.push(`<w:rFonts w:ascii="${X(st.font)}" w:hAnsi="${X(st.font)}" w:cs="${X(st.font)}"/>`)
  if (st.bold) r.push('<w:b/><w:bCs/>')
  if (st.size) r.push(`<w:sz w:val="${Math.round(st.size * 2)}"/><w:szCs w:val="${Math.round(st.size * 2)}"/>`)
  return { pPr: `<w:pPr>${p.join('')}</w:pPr>`, rPr: r.length ? `<w:rPr>${r.join('')}</w:rPr>` : '' }
}
export function patchWordStyles(xml, para) {
  let out = xml
  const add = []
  for (const st of Object.values(para || {})) {
    if (!st?.word || (!st.wordNew && !st.wordDirty)) continue
    const { pPr, rPr } = stylePropsXml(st)
    const re = new RegExp(`<w:style\\b[^>]*\\bw:styleId="${st.word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"[^>]*>[\\s\\S]*?</w:style>`)
    const m = re.exec(out)
    if (m) {
      if (!st.wordDirty) continue
      // מאפייני פסקה ותו חדשים; שאר ההגדרות (שם, basedOn, next, qFormat…) נשארות
      let blk = m[0].replace(/<w:pPr>[\s\S]*?<\/w:pPr>|<w:pPr\/>/, '').replace(/<w:rPr>[\s\S]*?<\/w:rPr>|<w:rPr\/>/, '')
      blk = blk.replace('</w:style>', pPr + rPr + '</w:style>')
      out = out.slice(0, m.index) + blk + out.slice(m.index + m[0].length)
    } else {
      add.push(`<w:style w:type="paragraph" w:customStyle="1" w:styleId="${X(st.word)}"><w:name w:val="${X(st.name || st.word)}"/>${st.basedOn ? `<w:basedOn w:val="${X(st.basedOn)}"/>` : ''}<w:next w:val="${X(st.word)}"/><w:qFormat/>${pPr}${rPr}</w:style>`)
    }
  }
  if (add.length) out = out.replace('</w:styles>', add.join('') + '</w:styles>')
  return out
}
