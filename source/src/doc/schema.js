// סכמת המסמך של ״כתביא״
import { dividerDOM } from './dividers.js'
import { Schema } from 'prosemirror-model'
import { tableNodes } from 'prosemirror-tables'
import { ImageFigure, IMAGE_DEFAULTS } from '../editor/figure.js'

// מאפייני פסקה משותפים. ערך null פירושו ״לפי הסגנון״
const blockAttrs = {
  id: { default: null },
  style: { default: null },      // מזהה סגנון פסקה
  align: { default: null },      // justify | right | left | center
  lastCenter: { default: null }, // שורה אחרונה במרכז
  indent2: { default: null },    // הזחת שורה שנייה עד המילה השנייה
  lead: { default: null },       // מספר מילים פותחות מודגשות (דיבור המתחיל)
  leadEnd: { default: null },    // דיבור המתחיל עד תו (למשל '.') – אופציונלי
  dropcap: { default: null },
  indent: { default: null },     // הזחת התחלה (em)
  firstIndent: { default: null },// הזחת שורה ראשונה (em)
  spaceBefore: { default: null },
  spaceAfter: { default: null },
  lineHeight: { default: null }, // מכפיל
  lineExact: { default: null },  // מ־2.6: ריווח שורות מדויק בנקודות (גובר על המכפיל)
  keepNext: { default: null },
  font: { default: null },
  size: { default: null },       // pt
  dir: { default: null },        // rtl | ltr | auto (מ־1.9; ריק = לפי החיבור)
  // ליטוש עמוד (מ־2.2)
  breakBefore: { default: null },  // 'page' – מתחיל בעמוד חדש; 'lock' – נעילת העמוד הקודם (העמוד הבא מתחיל כאן)
  keepTogether: { default: null }, // הפסקה לא מתפצלת בין עמודים
  nudge: { default: null },        // מספר שורות שעוברות לעמוד הבא כשהפסקה מתפצלת בסוף עמוד
  track: { default: null },        // ריווח אותיות באלפיות em (שלילי = צמצום)
  // 2.10: מספור של Word – wnum מספור ישיר מהמסמך ("numId:ilvl", "0" = בלי מספור); wl התווית המחושבת ("numId:ilvl|תווית|סיומת")
  wnum: { default: null },
  wl: { default: null },
}

function blockDomAttrs(node, extra = {}) {
  const a = node.attrs
  const attrs = { 'data-bid': a.id || undefined, class: 'blk' + (a.style ? ' st-' + a.style : ''), ...extra }
  const s = []
  if (a.align) s.push('text-align:' + a.align)
  if (a.lastCenter === true) s.push('text-align-last:center')
  if (a.lastCenter === false) s.push('text-align-last:auto')
  if (a.indent != null) s.push('margin-inline-start:' + a.indent + 'em')
  if (a.firstIndent != null) s.push('text-indent:' + a.firstIndent + 'em')
  if (a.spaceBefore != null) s.push('margin-top:' + a.spaceBefore + 'pt')
  if (a.spaceAfter != null) s.push('margin-bottom:' + a.spaceAfter + 'pt')
  if (a.font) s.push('font-family:' + cssFont(a.font))
  if (a.size) s.push('font-size:' + a.size + 'pt')
  if (a.lineHeight) s.push('--lhm:' + a.lineHeight)
  if (a.lineExact) s.push('line-height:' + a.lineExact + 'pt')
  if (s.length) attrs.style = s.join(';')
  if (a.indent2 != null) attrs['data-indent2'] = a.indent2 ? '1' : '0'
  if (a.lead != null) attrs['data-lead'] = String(a.lead)
  if (a.dropcap) attrs['data-dropcap'] = '1'
  if (a.keepNext) attrs['data-keepnext'] = '1'
  if (a.dir) attrs.dir = a.dir
  if (a.track) s.push('letter-spacing:' + (a.track / 1000) + 'em', 'word-spacing:' + (a.track / 500) + 'em')
  if (s.length) attrs.style = s.join(';')
  if (a.breakBefore) attrs['data-break'] = a.breakBefore
  if (a.keepTogether) attrs['data-keep'] = '1'
  if (a.nudge) attrs['data-nudge'] = String(a.nudge)
  if (a.track) attrs['data-track'] = String(a.track)
  if (a.wnum) attrs['data-wnum'] = a.wnum
  if (a.wl) { const [wn, label, suff] = a.wl.split('|'); attrs['data-wn'] = wn; attrs['data-wl'] = label + (suff === 'space' ? ' ' : suff === 'nothing' ? '' : '\u2003') }
  return attrs
}

export function cssFont(f) {
  if (!f) return 'inherit'
  return f.split(',').map(x => { x = x.trim(); return /^(serif|sans-serif|monospace|inherit)$/.test(x) || x.startsWith('"') ? x : '"' + x + '"' }).join(',')
}

function parseBlockAttrs(dom) {
  const st = dom.style
  const out = { id: dom.getAttribute('data-bid') || null }
  const cls = [...dom.classList].find(c => c.startsWith('st-'))
  if (cls) out.style = cls.slice(3)
  if (st && st.textAlign && st.textAlign !== 'start') out.align = st.textAlign === 'start' ? null : st.textAlign
  if (st && st.textAlignLast === 'center') out.lastCenter = true
  if (dom.getAttribute('data-indent2')) out.indent2 = dom.getAttribute('data-indent2') === '1'
  if (dom.getAttribute('data-lead')) out.lead = +dom.getAttribute('data-lead')
  if (['rtl', 'ltr', 'auto'].includes(dom.getAttribute('dir'))) out.dir = dom.getAttribute('dir')
  if (dom.getAttribute('data-break')) out.breakBefore = dom.getAttribute('data-break')
  if (dom.getAttribute('data-keep')) out.keepTogether = true
  if (dom.getAttribute('data-nudge')) out.nudge = +dom.getAttribute('data-nudge')
  if (dom.getAttribute('data-track')) out.track = +dom.getAttribute('data-track')
  if (dom.getAttribute('data-wnum')) out.wnum = dom.getAttribute('data-wnum')
  return out
}

const tn = tableNodes({
  tableGroup: 'block',
  cellContent: 'paragraph+',
  cellAttributes: {
    background: {
      default: null,
      getFromDOM(dom) { return dom.style.backgroundColor || null },
      setDOMAttr(value, attrs) { if (value) attrs.style = (attrs.style || '') + `background-color: ${value};` },
    },
  },
})

export const schema = new Schema({
  nodes: {
    doc: { content: 'block+' },
    paragraph: {
      content: 'inline*', group: 'block', attrs: blockAttrs,
      parseDOM: [{ tag: 'p', getAttrs: parseBlockAttrs }, { tag: 'div.blk', getAttrs: parseBlockAttrs }],
      toDOM(node) { return ['p', blockDomAttrs(node), 0] },
    },
    heading: {
      content: 'inline*', group: 'block', defining: true,
      attrs: { ...blockAttrs, level: { default: 1 }, deco: { default: null }, numbered: { default: true }, subtitle: { default: null }, tpl: { default: null } },
      parseDOM: [1, 2, 3, 4, 5, 6].map(l => ({ tag: 'h' + l, getAttrs: d => ({ ...parseBlockAttrs(d), level: Math.min(l, 4), tpl: d.getAttribute('data-tpl') || null }) })),
      toDOM(node) {
        const a = blockDomAttrs(node)
        a.class += ' hd hd' + node.attrs.level + (node.attrs.deco ? ' deco-' + node.attrs.deco : '')
        if (node.attrs.numbered === false) a['data-nonum'] = '1'
        if (node.attrs.tpl) { a['data-tpl'] = node.attrs.tpl; a['data-tpl-name'] = { regular: 'רגיל', mb: 'משנה ברורה', sa: 'שולחן ערוך', gemara: 'דף גמרא', parallel: 'טקסט מקביל', doc: 'חזרה לתבנית החיבור' }[node.attrs.tpl] || node.attrs.tpl }
        return ['h' + node.attrs.level, a, 0]
      },
    },
    ordered_list: {
      content: 'list_item+', group: 'block',
      attrs: { id: { default: null }, order: { default: 1 }, kind: { default: 'heb' }, cont: { default: false } },
      parseDOM: [{ tag: 'ol', getAttrs: d => ({ order: d.hasAttribute('start') ? +d.getAttribute('start') : 1, kind: d.getAttribute('data-kind') || 'decimal' }) }],
      toDOM(node) { return ['ol', { 'data-bid': node.attrs.id, 'data-kind': node.attrs.kind, start: node.attrs.order === 1 ? null : node.attrs.order, class: 'lst' }, 0] },
    },
    bullet_list: {
      content: 'list_item+', group: 'block', attrs: { id: { default: null } },
      parseDOM: [{ tag: 'ul' }],
      toDOM(node) { return ['ul', { 'data-bid': node.attrs.id, class: 'lst' }, 0] },
    },
    list_item: {
      content: 'paragraph block*', defining: true,
      parseDOM: [{ tag: 'li' }],
      toDOM() { return ['li', 0] },
    },
    blockquote: {
      content: 'block+', group: 'block', defining: true, attrs: { id: { default: null } },
      parseDOM: [{ tag: 'blockquote' }],
      toDOM(node) { return ['blockquote', { 'data-bid': node.attrs.id }, 0] },
    },
    divider: {
      // 3.1: caption = כיתוב במרכז המפריד (נשמר גם מקבצי 2.5)
      group: 'block', atom: true, selectable: true, attrs: { id: { default: null }, kind: { default: 'ornament' }, caption: { default: '' } },
      parseDOM: [{ tag: 'hr', getAttrs: d => ({ kind: d.getAttribute('data-kind') || 'line', caption: d.getAttribute('data-caption') || '' }) },
        { tag: 'div.dvc', getAttrs: d => ({ kind: d.getAttribute('data-kind') || 'diamond', caption: d.getAttribute('data-caption') || '' }) }],
      toDOM(node) { return dividerDOM(node) },
    },
    word_object: {
      inline: true, group: 'inline', atom: true, selectable: true,
      attrs: { key:{default:''}, boxParts:{default:null}, label:{default:''}, src:{default:''}, w:{default:0}, h:{default:0} },
      leafText: n => n.attrs.label || 'תמונה',
      toDOM(n) {
        const a = n.attrs, width = Math.max(0, Math.min(650, Number(a.w) || 0))
        const img = /^data:image\/(png|jpe?g|gif|webp);base64,/i.test(a.src)
        const style = width ? 'width:'+width+'mm;max-width:100%' : ''
        return img ? ['span',{class:'word-object wo-image',contenteditable:'false',title:a.label || 'תמונה מתוך Word',style},
          ['img',{src:a.src,alt:a.label || 'תמונה'}]] :
          ['span',{class:'word-object wo-box','data-word-object':a.key,contenteditable:'false',title:'לחיצה כפולה לעריכת תיבת טקסט פשוטה',style},a.label || 'תיבת טקסט']
      }
    },
    // 3.0: story = תחילת "סיפור" (טקסט של שרשרת מסגרות) בעלון; name = שמו
    page_break: {
      group: 'block', atom: true, attrs: { id: { default: null }, story: { default: null }, name: { default: null } },
      parseDOM: [{ tag: 'div.pagebreak', getAttrs: d => ({ story: d.getAttribute('data-story') || null, name: d.getAttribute('data-name') || null }) }],
      toDOM(node) { return node.attrs.story ? ['div', { class: 'pagebreak ly-story', 'data-bid': node.attrs.id, 'data-story': node.attrs.story, 'data-name': node.attrs.name || '' }] : ['div', { class: 'pagebreak', 'data-bid': node.attrs.id }] },
    },
    toc: {
      group: 'block', atom: true, attrs: { id: { default: null }, depth: { default: 2 }, title: { default: 'תוכן העניינים' } },
      parseDOM: [{ tag: 'div.toc' }],
      toDOM(node) { return ['div', { class: 'toc', 'data-bid': node.attrs.id }] },
    },
    image: {
      group: 'block', atom: true, draggable: true,
      attrs: { id: { default: null }, src: { default: '' }, ...Object.fromEntries(Object.entries(IMAGE_DEFAULTS).map(([k, v]) => [k, { default: v }])) },
      parseDOM: [{ tag: 'figure.img', getAttrs: d => ImageFigure.parse(d) }, { tag: 'img[src]', getAttrs: d => ImageFigure.parse(d) }],
      toDOM(node) { return ImageFigure.spec(node.attrs) },
    },
    // דף שער (מ־2.2): עמוד שלם, התוכן במרכז, בלי כותרת רצה ומספר עמוד
    title_page: {
      // look (מ־2.3): צורת השער – plain פשוט, frame מסגרת קלאסית, gate שער גמרא (עמודים וקשת), full שער מלא
      content: 'paragraph+', group: 'block', defining: true, isolating: true, attrs: { id: { default: null }, look: { default: 'plain' } },
      parseDOM: [{ tag: 'section.titlepage', getAttrs: d => ({ id: d.getAttribute('data-bid'), look: d.getAttribute('data-look') || 'plain' }) }],
      toDOM(node) { const lk = node.attrs.look || 'plain'; return ['section', { class: 'titlepage' + (lk !== 'plain' ? ' tp-' + lk : ''), 'data-bid': node.attrs.id, ...(lk !== 'plain' ? { 'data-look': lk } : {}) }, 0] },
    },
    ...tn,
    text: { group: 'inline' },
    hard_break: {
      inline: true, group: 'inline', selectable: false,
      parseDOM: [{ tag: 'br' }],
      toDOM() { return ['br'] },
    },
    // ביאור / הערה: צומת מוטבע שתוכנו נשמר בתוכו, עם מזהה ומערכת
    note: {
      inline: true, group: 'inline', content: 'inline*', atom: true,
      attrs: { id: { default: null }, sys: { default: 's1' },done:{default:false} },
      parseDOM: [{ tag: 'span.ky-note', getAttrs: d => ({ id: d.getAttribute('data-nid'), sys: d.getAttribute('data-sys'),done:d.getAttribute('data-done')==='1' }) }],
      toDOM(node) { return ['span', { class: 'ky-note', 'data-nid': node.attrs.id, 'data-sys': node.attrs.sys,'data-done':node.attrs.done?'1':null }, 0] },
    },
  },
  marks: {
    // עוגן טווח של הערה
    anchor: {
      attrs: { nid: { default: null } }, inclusive: false, excludes: '',
      parseDOM: [{ tag: 'span.ky-anchor', getAttrs: d => ({ nid: d.getAttribute('data-anchor') }) }],
      toDOM(m) { return ['span', { class: 'ky-anchor', 'data-anchor': m.attrs.nid }, 0] },
    },
    bold: {
      parseDOM: [{ tag: 'strong' }, { tag: 'b', getAttrs: n => n.style.fontWeight != 'normal' && null }, { style: 'font-weight', getAttrs: v => /^(bold(er)?|[5-9]\d{2,})$/.test(v) && null }],
      toDOM() { return ['strong', 0] },
    },
    italic: { parseDOM: [{ tag: 'i' }, { tag: 'em' }, { style: 'font-style=italic' }], toDOM() { return ['em', 0] } },
    underline: { parseDOM: [{ tag: 'u' }, { style: 'text-decoration=underline' }], toDOM() { return ['u', 0] } },
    strike: { parseDOM: [{ tag: 's' }, { tag: 'del' }], toDOM() { return ['s', 0] } },
    sup: { excludes: 'sub', parseDOM: [{ tag: 'sup' }], toDOM() { return ['sup', 0] } },
    sub: { excludes: 'sup', parseDOM: [{ tag: 'sub' }], toDOM() { return ['sub', 0] } },
    color: {
      attrs: { color: {} },
      parseDOM: [{ style: 'color', getAttrs: v => ({ color: v }) }],
      toDOM(m) { return ['span', { style: 'color:' + m.attrs.color }, 0] },
    },
    highlight: {
      attrs: { color: { default: '#fff2a8' } },
      parseDOM: [{ tag: 'mark' }],
      toDOM(m) { return ['mark', { style: 'background:' + m.attrs.color }, 0] },
    },
    font: {
      attrs: { family: {} },
      parseDOM: [{ tag: 'span[data-font]', getAttrs: d => ({ family: d.getAttribute('data-font') }) }],
      toDOM(m) { return ['span', { 'data-font': m.attrs.family, style: 'font-family:' + cssFont(m.attrs.family) }, 0] },
    },
    size: {
      attrs: { pt: {} },
      parseDOM: [{ tag: 'span[data-size]', getAttrs: d => ({ pt: +d.getAttribute('data-size') }) }],
      toDOM(m) { return ['span', { 'data-size': m.attrs.pt, style: 'font-size:' + m.attrs.pt + 'pt' }, 0] },
    },
    // הקטנה/הגדלה יחסית לגודל הטקסט (למשל סוגריים ותוכנם, מ־1.9)
    scale: {
      attrs: { pct: { default: 85 } },
      parseDOM: [{ tag: 'span[data-scale]', getAttrs: d => ({ pct: +d.getAttribute('data-scale') || 85 }) }],
      toDOM(m) { return ['span', { 'data-scale': m.attrs.pct, style: 'font-size:' + m.attrs.pct + '%' }, 0] },
    },
    // סגנונות תווים תורניים
    // 2.10: סגנון תו של Word (מזהה הסגנון בכתביא; ההגדרות ב־meta.styles.wchars)
    wchar: {
      attrs: { id: { default: '' } },
      parseDOM: [{ tag: 'span[data-wc]', getAttrs: d => ({ id: d.getAttribute('data-wc') }) }],
      toDOM(m) { return ['span', { 'data-wc': m.attrs.id, class: 'wc-' + m.attrs.id }, 0] },
    },
    dibur: { parseDOM: [{ tag: 'span.cs-dibur' }], toDOM() { return ['span', { class: 'cs-dibur' }, 0] } },
    source: { parseDOM: [{ tag: 'span.cs-source' }], toDOM() { return ['span', { class: 'cs-source' }, 0] } },
    quote: { parseDOM: [{ tag: 'span.cs-quote' }], toDOM() { return ['span', { class: 'cs-quote' }, 0] } },
    spaced: { parseDOM: [{ tag: 'span.cs-spaced' }], toDOM() { return ['span', { class: 'cs-spaced' }, 0] } },
    rashi: { parseDOM: [{ tag: 'span.cs-rashi' }], toDOM() { return ['span', { class: 'cs-rashi' }, 0] } },
    // ביאור משולב – נשאר בגוף הטקסט עם גופן וגודל משלו
    inline_note: { parseDOM: [{ tag: 'span.cs-inline' }], toDOM() { return ['span', { class: 'cs-inline' }, 0] } },
  },
})

export const BLOCK_ATTR_KEYS = Object.keys(blockAttrs)
