// סידור המסמך ל־DOM של מנוע העימוד (makeSerializer)
import { DOMSerializer } from 'prosemirror-model'
import { schema } from '../../doc/schema.js'
import { leadRange, leadOf, leadCss, styleOf } from '../../editor/plugins.js'
import { hangOf } from '../../doc/hangindent.js'
import { applyJoin } from '../../doc/borderjoin.js'
import { wrapTabs } from '../../doc/paraframe.js'
import { tabPlan } from '../../doc/tabplan.js'
import { tableDOM } from '../../doc/tablesize.js'
import { tocDOM } from '../../doc/toclook.js'
import { entriesFor } from '../../doc/tocentries.js'
import { indexDOM } from '../../doc/indexdom.js'
import { xrefData } from '../../doc/refnodes.js'
import { pageWords } from '../../doc/plaintext.js'

// מנוע העימוד של ״רושם״
// שיטה: גוף החיבור וכל מדור הערות מוצגים פעם אחת כ״זרם״ רציף ברוחב הטור שלהם.
// העמודים הם חלונות חיתוך לתוך הזרמים, בגבולות שורה, כך ששבירת השורות והיישור זהים לחלוטין
// בכל מקום, והמדידה נעשית פעם אחת.

export const PT = 96 / 72

// ---------- סידור (serialization) ----------
export function makeSerializer(ctx) {
  const nodes = DOMSerializer.nodesFromSchema(schema)
  const marks = DOMSerializer.marksFromSchema(schema)
  let ser
  const o = {
    ...nodes,
    paragraph(node) {
      const spec = schema.nodes.paragraph.spec.toDOM(node)
      const { dom, contentDOM } = DOMSerializer.renderSpec(document, spec)
      const st = styleOf(ctx.meta, node) || {}
      const { n, until } = leadOf(ctx.meta, node)
      const r = leadRange(node, n, until)
      const indent2 = node.attrs.indent2 != null ? node.attrs.indent2 : st.indent2
      if (hangOf(indent2)) {
        if (!node.attrs.dropcap) {
          dom.classList.add('hang-indent')
          dom.dataset.hang = indent2
        }
      } else if (indent2) {
        dom.classList.add('i2')
        const f1 = document.createElement('span')
        f1.className = 'i2a'
        const f2 = document.createElement('span')
        f2.className = 'i2b'
        contentDOM.append(f1, f2)
      }
      if (node.attrs.dropcap) dom.classList.add('dropcap')
      // מספר סעיף אוטומטי
      const sn = ctx.num.paras && ctx.num.paras.get(node.attrs.id)
      if (sn) {
        const s = document.createElement('span')
        s.className = 'hnum snum'
        s.textContent = sn + ' '
        contentDOM.append(s)
      }
      if (r && r.to > 0) {
        const lead = document.createElement('span')
        lead.className = 'lead'
        const css = leadCss(ctx.meta, node)
        if (css) lead.style.cssText = css
        lead.append(ser.serializeFragment(node.content.cut(0, r.to)))
        contentDOM.append(lead, ser.serializeFragment(node.content.cut(r.to)))
      } else contentDOM.append(ser.serializeFragment(node.content))
      if (!node.content.size) contentDOM.append(document.createElement('br'))
      return { dom }
    },
    heading(node) {
      const spec = schema.nodes.heading.spec.toDOM(node)
      const { dom, contentDOM } = DOMSerializer.renderSpec(document, spec)
      const deco = node.attrs.deco || (ctx.meta.styles.heading[node.attrs.level] || {}).deco
      if (deco) dom.classList.add('deco-' + deco)
      const drop = ctx.num.drops?.get(node.attrs.id)
      if (drop) dom.style.marginTop = drop + 'mm'
      const pre = ctx.num.heads.get(node.attrs.id)
      if (pre) {
        const s = document.createElement('span')
        s.className = 'hnum'
        s.textContent = pre
        contentDOM.append(s)
      }
      const t = document.createElement('span')
      t.className = 'ht'
      t.append(ser.serializeFragment(node.content))
      contentDOM.append(t)
      ctx.headings.push({ id: node.attrs.id, level: node.attrs.level, text: (pre ? pre + ' ' : '') + node.textContent })
      return { dom }
    },
    note(node) {
      const sec = ctx.secOf(node.attrs.sys)
      if (ctx.sys(node.attrs.sys).nestedOnly) {
        const span = document.createElement('span')
        span.className = 'pw-nested-text'
        span.append((ctx.num.labels.get(node.attrs.id)?.mark || '‹›') + ' (', ser.serializeFragment(node.content), ')')
        return { dom: span }
      }
      const pos = sec ? sec.position : 'hidden'
      if (pos === 'hidden') {
        const s = document.createElement('span')
        s.className = 'nhid'
        return { dom: s }
      }
      if (pos === 'inline') {
        const s = document.createElement('span')
        s.className = 'inl-note'
        s.dataset.nid = node.attrs.id
        s.append('(', ser.serializeFragment(node.content), ')')
        return { dom: s }
      }
      const sys = ctx.sys(node.attrs.sys)
      const l = ctx.num.labels.get(node.attrs.id)
      const s = document.createElement('span')
      s.className = 'nmark' + (sys.raise ? ' raise' : '')
      s.dataset.nid = node.attrs.id
      s.dataset.sys = node.attrs.sys
      s.textContent = l ? l.mark : ''
      s.style.fontSize = (sys.markSize || 0.75) + 'em'
      return { dom: s }
    },
    toc: node => ({ dom: tocDOM(node.attrs, entriesFor(node.attrs, ctx.tocEntries)) }),
    section_break(node) {
      const d = document.createElement('div')
      d.className = 'sectbreak'
      d.dataset.bid = node.attrs.id
      return { dom: d }
    },
    column_break(node) {
      const d = document.createElement('div')
      d.className = 'colbreak'
      d.dataset.bid = node.attrs.id
      return { dom: d }
    },
    // הפניה לעמוד מתמלאת אחרי העימוד (layout/refpages.js)
    xref(node) {
      const d = document.createElement('span')
      for (const [name, value] of Object.entries(xrefData(node.attrs))) if (value != null) d.setAttribute(name, value)
      d.textContent = pageWords(node.attrs, '000') || node.attrs.cache || ''
      return { dom: d }
    },
    index_entry(node) {
      const d = document.createElement('span')
      d.className = 'ixe'
      d.dataset.term = node.attrs.term
      return { dom: d }
    },
    index_block: node => ({ dom: indexDOM(node.attrs, ctx.ixData || []) }),
    page_break(node) {
      const d = document.createElement('div')
      d.className = 'pagebreak'
      d.dataset.bid = node.attrs.id
      return { dom: d }
    },
    image(node) {
      return DOMSerializer.renderSpec(document, schema.nodes.image.spec.toDOM(node))
    },
    table: node => tableDOM(node, ser)
  }
  ser = new ParagraphSerializer(o, marks, ctx)
  return ser
}

// מה שתלוי בפסקה כולה ובשכנותיה: תחנות הטאב (כל טאב עטוף ב־span.tabch) ומסגרת שמשותפת לפסקאות רצופות
class ParagraphSerializer extends DOMSerializer {
  constructor(nodes, marks, { meta, joins }) {
    super(nodes, marks)
    this.meta = meta
    /** @type {Map<any, import('../../doc/borderjoin.js').Join> | undefined} */
    this.joins = joins
  }
  serializeNodeInner(node, options) {
    const dom = super.serializeNodeInner(node, options)
    if (!node.isTextblock || dom.nodeType !== 1) return dom
    const plan = tabPlan(node, this.meta)
    if (plan) {
      const { stops, gap, end } = plan
      dom.classList.add('tabfit')
      Object.assign(dom.dataset, { stops, gap: String(gap), ...(end ? { tabend: end.leader } : {}) })
      wrapTabs(dom)
    }
    applyJoin(dom, this.joins?.get(node))
    return dom
  }
}
