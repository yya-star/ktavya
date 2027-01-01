// @ts-check
// ייצוא HTML וטקסט/Markdown
import { DOMSerializer } from 'prosemirror-model'
import { schema } from '../../doc/schema.js'
import { dividerText } from '../../doc/dividers.js'
import { computeNumbering } from '../../editor/plugins.js'
import { dressItem, listLabels } from '../../doc/listlabels.js'
import { markText } from '../../doc/flatlist.js'
import { docCSS } from '../../doc/docstyles.js'
import { artOf, dressTitle, titleRoom } from '../../layout/decor/title.js'
import { tableDOM } from '../../doc/tablesize.js'
import { escapeHtml } from '../../util.js'
import { resolvedDoc } from '../../editor/track/resolve.js'
import { describe } from '../../editor/picturefx.js'
import { isInlinePicture } from '../../doc/inlinepicture.js'
import { tocDOM } from '../../doc/toclook.js'
import { entriesFor } from '../../doc/tocentries.js'
import { indexDOM } from '../../doc/indexdom.js'
import { headLook } from '../../shared/ornaments/data/heads.js'
import { looksIn } from '../../ornaments/looks.js'
import { linkRefs, REFS_CSS, textRefs } from './reftext.js'

// ייצוא: HTML, טקסט, Markdown, Word (DOCX)

export function notesBySystem(doc, meta) {
  const num = computeNumbering(doc, meta)
  const byId = new Map()
  doc.descendants(n => {
    if (n.type.name === 'note') byId.set(n.attrs.id, n)
    return true
  })
  const groups = meta.systems.map(s => ({ sys: s, ids: num.order.filter(id => num.labels.get(id).sys === s.id) }))
  return { num, byId, groups }
}

// ---------- HTML ----------
export function exportHTML(source, meta, opts = {}) {
  const doc = resolvedDoc(source), // שינויים במעקב: הנוסח הסופי
    { num, byId, groups } = notesBySystem(doc, meta),
    refs = textRefs(doc, meta, num)
  const nodes = DOMSerializer.nodesFromSchema(schema)
  let ser
  ser = new DOMSerializer(
    {
      ...nodes,
      note(node) {
        const a = document.createElement('a')
        const l = num.labels.get(node.attrs.id)
        a.className = 'nmark'
        a.href = '#n-' + node.attrs.id
        a.id = 'r-' + node.attrs.id
        a.textContent = l ? l.mark || '*' : '*'
        return { dom: a }
      },
      paragraph(node) {
        const got = DOMSerializer.renderSpec(document, schema.nodes.paragraph.spec.toDOM(node))
        if (got.dom.dataset.cap) got.dom.classList.add('dropcap')
        return got
      },
      heading(node) {
        const { dom, contentDOM } = DOMSerializer.renderSpec(document, schema.nodes.heading.spec.toDOM(node))
        const pre = num.heads.get(node.attrs.id),
          deco = node.attrs.deco || meta.styles.heading[node.attrs.level]?.deco
        if (headLook(deco)) dom.classList.add('deco-' + deco)
        if (pre) contentDOM.append(pre + ' ')
        contentDOM.append(ser.serializeFragment(node.content))
        return { dom }
      },
      table: node => tableDOM(node, ser),
      toc: node => ({ dom: tocDOM(node.attrs, entriesFor(node.attrs, refs.entries)) }),
      index_block: node => ({ dom: indexDOM(node.attrs, refs.terms()) })
    },
    DOMSerializer.marksFromSchema(schema)
  )
  const body = document.createElement('div')
  body.className = 'ky-doc'
  body.append(ser.serializeFragment(doc.content))
  const ll = listLabels(doc)
  body.querySelectorAll('li').forEach((li, i) => dressItem(li, ll[i]))
  for (const g of groups) {
    if (!g.ids.length) continue
    const sec = document.createElement('section')
    sec.className = 'notes'
    const h = document.createElement('h2')
    h.textContent = g.sys.name
    sec.append(h)
    for (const id of g.ids) {
      const p = document.createElement('p')
      p.id = 'n-' + id
      const a = document.createElement('a')
      a.href = '#r-' + id
      a.className = 'back'
      a.textContent = num.labels.get(id).label || '↩'
      p.append(a, ' ', ser.serializeFragment(byId.get(id).content))
      sec.append(p)
    }
    body.append(sec)
  }
  linkRefs(body, refs)
  // שער מעוטר: בגודל של דף, כי הציור שלו בנוי למידות קבועות
  for (const sec of /** @type {NodeListOf<HTMLElement>} */ (body.querySelectorAll('section.tp-art'))) {
    const room = titleRoom(meta.layout.page)
    dressTitle(sec, artOf(sec), room)
    Object.assign(sec.style, { width: room.w + 'px', minHeight: room.h + 'px' })
  }
  const css =
    docCSS(meta, '.ky-doc', looksIn(doc, meta)) +
    `
body{max-width:820px;margin:30px auto;padding:0 20px;direction:rtl;background:#fff}
.ky-doc figure.img{margin:.6em auto;position:relative;max-width:100%}.ky-doc figure.img.al-right{margin-right:0;margin-left:auto}.ky-doc figure.img.al-left{margin-left:0;margin-right:auto}
.ky-doc figure.img .imgbox{position:relative;width:100%}.ky-doc figure.img .imgbox.crop{overflow:hidden}.ky-doc figure.img .imgbox>img{display:block;width:100%;height:auto}
.ky-doc figure.img figcaption{text-align:center;font-size:.82em;margin-top:.3em}.ky-doc figure.img.wrap{float:right;margin:.15em 0 .3em 1em}.ky-doc figure.img.wrap.al-left{float:left;margin:.15em 1em .3em 0}
.ky-doc section.titlepage{min-height:60vh;display:flex;flex-direction:column;justify-content:center;page-break-after:always;border-bottom:1px solid #ccc;margin-bottom:2em}
.ky-doc section.tp-art{box-sizing:border-box;max-width:100%;border:0;margin:0 auto 2em;background:none no-repeat center/100% 100%;print-color-adjust:exact}.ky-doc section.tp-top{justify-content:flex-start}.ky-doc section.tp-spread{justify-content:space-between}.ky-doc section.tp-spread:has(>p[data-keepnext])>p:not([data-keepnext])+p{margin-top:auto!important}
.ky-doc hr.dv{border:none;margin:1em auto;text-align:center;color:var(--dv,#555)}.ky-doc hr.dv-line{border-top:1px solid;width:40%}.ky-doc hr.dv-double{border-top:3px double;width:50%}.ky-doc hr.dv-ornament::after{content:"❦";font-size:1.3em}.ky-doc hr.dv-stars::after{content:"✻   ✻   ✻";white-space:pre}
.ky-doc .dvc{display:flex;align-items:center;justify-content:center;gap:.6em;margin:.9em auto;width:78%;color:var(--dv,#5a4f3f);text-align:center;break-inside:avoid;print-color-adjust:exact}.ky-doc .dvc-side{flex:1 1 0;border-top:1px solid;opacity:.75}.ky-doc :is(.dvc-ornament,.dvc-stars,.dvc-leaves) .dvc-side{max-width:20%}
.ky-doc .dvc-mid{max-width:72%;white-space:pre-wrap}.ky-doc .dvc-has .dvc-mid{font-weight:700}.ky-doc .dvc-pearls .dvc-side{border-top:4px dotted}.ky-doc .dvc-bars .dvc-side{border-top:3px double}.ky-doc .dvc-label .dvc-mid{border:3px double;padding:.1em .8em}
.ky-doc .nmark{font-weight:700;text-decoration:none;color:#7a4b12;font-size:.8em;vertical-align:super;line-height:0}
.ky-doc section.notes{border-top:1px solid #999;margin-top:2em;font-size:.88em}
.ky-doc section.notes h2{font-size:1.1em}
.ky-doc section.notes p{margin:.3em 0}
.ky-doc u[data-u=dotdash] mark{mix-blend-mode:multiply}
.ky-doc a.back{font-weight:700;text-decoration:none;color:#7a4b12}
.ky-doc .lst{margin:0 0 .4em}.ky-doc li{position:relative;list-style:none}.ky-doc li::before{content:attr(data-label);position:absolute}
.ky-doc .lead,.ky-doc .cs-dibur{font-weight:700}.ky-doc .cs-spaced{letter-spacing:.2em}
.ky-doc .deco-frame{border:3px double #444;padding:.2em 1em;width:fit-content;margin-inline:auto}
.ky-doc .pagebreak{break-after:page}
.ky-doc table{border-collapse:collapse;width:100%;margin:.5em 0;table-layout:fixed}.ky-doc :is(td,th){border:1px solid #999;padding:3px 6px;vertical-align:top}.ky-doc :is(td,th) p{margin:0;text-align:start}
.ky-doc table[data-borders=outer]{border:1px solid #999}.ky-doc table:is([data-borders=outer],[data-borders=none]) :is(td,th){border:none}
.ky-doc table[data-borders=inner]{border-style:hidden}.ky-doc table[data-borders=horiz]{border-inline-style:hidden}.ky-doc table[data-borders=horiz] :is(td,th){border-inline:none}
.ky-doc table[data-align=center]{margin-inline:auto}.ky-doc table[data-align=end]{margin-right:auto}` +
    REFS_CSS
  return `<!DOCTYPE html><html lang="he" dir="rtl"><head><meta charset="utf-8"><title>${escapeHtml(meta.title)}</title><style>${css}</style></head><body>${body.outerHTML}</body></html>`
}

// ---------- טקסט ----------
function pictureText(node) {
  const about = describe(node.attrs)
  return about ? '[תמונה: ' + about + ']' : '[תמונה]'
}
function inlineText(node, num, refs) {
  let s = ''
  node.forEach(c => {
    if (c.isText) s += c.text
    else if (c.type.name === 'note') {
      const l = num.labels.get(c.attrs.id)
      s += l && l.mark ? l.mark : ''
    } else if (c.type.name === 'hard_break') s += '\n'
    else if (isInlinePicture(c)) s += pictureText(c)
    else s += refs.inline(c) ?? ''
  })
  return s
}
function mdInline(node, num, refs) {
  let s = ''
  node.forEach(c => {
    if (c.isText) {
      let t = c.text
      if (c.marks.some(m => m.type.name === 'bold' || m.type.name === 'dibur')) t = `**${t}**`
      if (c.marks.some(m => m.type.name === 'italic')) t = `*${t}*`
      s += t
    } else if (c.type.name === 'note') s += `[^${encodeURIComponent(c.attrs.id)}]`
    else if (c.type.name === 'hard_break') s += '  \n'
    else if (isInlinePicture(c)) s += pictureText(c)
    else s += refs.inline(c) ?? ''
  })
  return s
}

export function exportText(source, meta, md = false) {
  const doc = resolvedDoc(source),
    { num, byId, groups } = notesBySystem(doc, meta),
    refs = textRefs(doc, meta, num),
    lineOf = node => (md ? mdInline(node, num, refs) : inlineText(node, num, refs))
  const out = []
  const ll = listLabels(doc)
  let li = 0
  function block(n, depth = 0) {
    const t = n.type.name
    if (t === 'heading') {
      const pre = num.heads.get(n.attrs.id)
      out.push((md ? '#'.repeat(n.attrs.level) + ' ' : '') + (pre ? pre + ' ' : '') + lineOf(n))
      out.push('')
    } else if (t === 'paragraph') {
      const sn = num.paras && num.paras.get(n.attrs.id)
      out.push((sn ? sn + ' ' : '') + lineOf(n))
      out.push('')
    } else if (t === 'ordered_list' || t === 'bullet_list') {
      n.forEach(item => {
        const info = ll[li++],
          lab = info?.label ?? '•'
        item.forEach((c, o, i) => {
          if (i === 0 && c.type.name === 'paragraph')
            out.push(
              '  '.repeat(depth) + (md ? (info?.list.spec.fmt === 'bullet' ? '- ' : '1. ') : lab + ' ') + lineOf(c)
            )
          else block(c, depth + 1)
        })
      })
      out.push('')
    } else if (t === 'page_break') out.push(md ? '\n---\n' : '\f')
    else if (t === 'divider')
      out.push(md ? (n.attrs.caption ? '\n*** ' + n.attrs.caption + ' ***\n' : '\n***\n') : dividerText(n))
    else if (t === 'table') {
      n.forEach((row, offset, index) => {
        const cells = mapChildren(row, cell => {
          const parts = []
          cell.descendants(child => {
            if (!child.isTextblock) return true
            parts.push((child.attrs.li ? markText(child.attrs.li) : '') + lineOf(child))
            return false
          })
          const text = parts.join(md ? '<br>' : ' ')
          return md ? text.replace(/\|/g, '\\|').replace(/\n/g, '<br>') : text
        })
        out.push(md ? '| ' + cells.join(' | ') + ' |' : cells.join('\t'))
        if (md && !index) out.push('| ' + cells.map(() => '---').join(' | ') + ' |')
      })
      out.push('')
    } else if (t === 'blockquote' || t === 'title_page') n.forEach(c => block(c, depth))
    else if (t === 'image') out.push(pictureText(n))
    else {
      const auto = refs.block(n)
      if (!auto) return
      if (auto.title) out.push((md ? '## ' : '') + auto.title, '')
      for (const { text, depth } of auto.rows) out.push('  '.repeat(depth) + (md ? '- ' : '') + text)
      out.push('')
    }
  }
  doc.forEach(n => block(n))
  for (const g of groups) {
    if (!g.ids.length) continue
    out.push('', md ? '## ' + g.sys.name : '==== ' + g.sys.name + ' ====', '')
    for (const id of g.ids) {
      const l = num.labels.get(id)
      const content = lineOf(byId.get(id))
      out.push(md ? `[^${encodeURIComponent(id)}]: ${content}` : `${l.label || '*'} ${content}`)
      if (md) out.push('')
    }
  }
  return out.join('\n')
}
function mapChildren(n, f) {
  const a = []
  n.forEach(c => a.push(f(c)))
  return a
}
