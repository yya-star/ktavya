// סכמת המסמך של ״רושם״
import { dividerDOM } from './dividers.js'
import { sectionLabel } from './sections.js'
import { hexColor } from './colors.js'
import { FRAME_ATTRS, frameCss, frameData, parseFrame } from './paraframe.js'
import { cleanWordSpace, spacingCss } from './spacing.js'
import { LIST_ATTRS, listData, parseList } from './listattrs.js'
import { Schema } from 'prosemirror-model'
import { tableNodes } from 'prosemirror-tables'
import { ImageFigure, IMAGE_DEFAULTS } from '../editor/figure.js'
import { PICTURE_ATTRS } from '../editor/picturefx.js'
import { FX_MARKS } from './runfx.js'
import { TEXTFX_MARKS } from './textfx.js'
import { tableRowDOM } from '../word/tableobject.js'
import { late } from './lateattrs.js'

// מאפייני פסקה משותפים. ערך null פירושו ״לפי הסגנון״
const blockAttrs = {
  id: { default: null },
  style: { default: null }, // מזהה סגנון פסקה
  align: { default: null }, // justify | right | left | center
  lastCenter: { default: null }, // שורה אחרונה במרכז
  indent2: { default: null }, // הזחת שורה שנייה עד המילה השנייה
  lead: { default: null }, // מספר מילים פותחות מודגשות (דיבור המתחיל)
  leadEnd: { default: null }, // דיבור המתחיל עד תו (למשל '.') – אופציונלי
  dropcap: { default: null }, // true / 2 / 3 / 4 – מספר השורות (true = 3)
  ending: { default: null },
  numbered: { default: null }, // false – פסקה בלי מספר סעיף אוטומטי     // 'goblet' – סיום בצורת כוס הפוכה
  indent: { default: null }, // הזחת התחלה (em)
  firstIndent: { default: null }, // הזחת שורה ראשונה (em)
  spaceBefore: { default: null },
  spaceAfter: { default: null },
  lineHeight: { default: null }, // מכפיל
  lineExact: { default: null }, // ריווח שורות מדויק בנקודות (גובר על המכפיל)
  keepNext: { default: null },
  font: { default: null },
  size: { default: null }, // pt
  dir: { default: null }, // rtl | ltr | auto (ריק = לפי החיבור)
  // ליטוש עמוד
  breakBefore: { default: null }, // 'page' – מתחיל בעמוד חדש; 'lock' – נעילת העמוד הקודם (העמוד הבא מתחיל כאן)
  keepTogether: { default: null }, // הפסקה לא מתפצלת בין עמודים
  nudge: { default: null }, // מספר שורות שעוברות לעמוד הבא כשהפסקה מתפצלת בסוף עמוד
  track: { default: null }, // ריווח אותיות באלפיות em (שלילי = צמצום)
  wordSpace: { default: null }, // הרווח שבין המילים, באחוזים מהרגיל (doc/spacing.js)
  // מספור של Word – wnum מספור ישיר מהמסמך ("numId:ilvl", "0" = בלי מספור); wl התווית המחושבת ("numId:ilvl|תווית|סיומת")
  wnum: { default: null },
  wl: { default: null },
  ...FRAME_ATTRS, // הזחה מהסוף, גבול, רקע, תחנות טאב (doc/paraframe.js)
  // כמו ב־Word
  lineMin: { default: null }, // ריווח שורות "לפחות" בנקודות (lineExact גובר)
  ctxSpace: { default: null }, // true – בלי רווח לפני/אחרי מול פסקה באותו סגנון (Word: contextualSpacing); false – גם אם הסגנון אומר כן
  widow: { default: null }, // שורה יתומה/אלמנה לפסקה: false – מותר לפצל בכל שורה; true – לפחות 2 שורות; null – לפי הגדרת החיבור
  mirror: { default: null }, // הזחות מראה: בעמוד זוגי ההזחה מההתחלה והזחה מהסוף מתחלפות (בפריסת העמודים)
  outline: { default: null }, // רמת חלוקה 1–4 לפסקה רגילה: מופיעה בחלונית המבנה ובתוכן העניינים
  cols: { default: null }, // טורים לפסקה (1–6) – גובר על הסגנון ועל החיבור; null = כמו הסגנון/החיבור
  ...late(['paragraph', 'heading'], { noLineNum: { default: null } }) // true – בלי מספור שורות (doc/pagedecor.js)
}

function blockDomAttrs(node, extra = {}) {
  const a = node.attrs
  const attrs = {
    'data-bid': a.id || undefined,
    class: 'blk' + (a.style ? ' st-' + a.style : '') + (a.ending === 'goblet' ? ' goblet' : ''),
    ...extra
  }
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
  else if (a.lineMin) s.push('line-height:max(' + a.lineMin + 'pt, 1.2em)') // לפחות – לא פחות מריווח יחיד של הגופן
  if (s.length) attrs.style = s.join(';')
  if (a.indent2 != null) attrs['data-indent2'] = a.indent2 ? '1' : '0'
  if (a.lead != null) attrs['data-lead'] = String(a.lead)
  if (a.dropcap) attrs['data-dropcap'] = a.dropcap === true ? '1' : String(a.dropcap)
  if (a.ending) attrs['data-ending'] = a.ending
  if (a.keepNext) attrs['data-keepnext'] = '1'
  if (a.ctxSpace != null) attrs['data-ctx'] = a.ctxSpace ? '1' : '0'
  if (a.widow != null) attrs['data-widow'] = a.widow ? '1' : '0'
  if (a.mirror) attrs['data-mirror'] = '1'
  if (a.outline) attrs['data-outline'] = String(a.outline)
  if (a.cols) attrs['data-cols'] = String(a.cols)
  if (a.noLineNum) attrs['data-noln'] = '1'
  if (a.dir) attrs.dir = a.dir
  s.push(...spacingCss(a))
  s.push(...frameCss(a))
  frameData(a, attrs)
  if (s.length) attrs.style = s.join(';')
  if (a.breakBefore) attrs['data-break'] = a.breakBefore
  if (a.keepTogether) attrs['data-keep'] = '1'
  if (a.nudge) attrs['data-nudge'] = String(a.nudge)
  if (a.track) attrs['data-track'] = String(a.track)
  if (a.wordSpace) attrs['data-words'] = String(a.wordSpace)
  if (a.wnum) attrs['data-wnum'] = a.wnum
  if (a.wl) {
    const [wn, label, suff] = a.wl.split('|')
    attrs['data-wn'] = wn
    attrs['data-wl'] = label + (suff === 'space' ? ' ' : suff === 'nothing' ? '' : '\u2003')
  }
  return attrs
}

export function cssFont(f) {
  if (!f) return 'inherit'
  return f
    .split(',')
    .map(x => {
      x = x.trim()
      return /^(serif|sans-serif|monospace|inherit)$/.test(x) || x.startsWith('"') ? x : '"' + x + '"'
    })
    .join(',')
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
  if (dom.getAttribute('data-dropcap')) {
    const d = dom.getAttribute('data-dropcap')
    out.dropcap = d === '1' ? true : +d || true
  }
  if (dom.getAttribute('data-ending')) out.ending = dom.getAttribute('data-ending')
  if (['rtl', 'ltr', 'auto'].includes(dom.getAttribute('dir'))) out.dir = dom.getAttribute('dir')
  if (dom.getAttribute('data-break')) out.breakBefore = dom.getAttribute('data-break')
  if (dom.getAttribute('data-keep')) out.keepTogether = true
  if (dom.getAttribute('data-nudge')) out.nudge = +dom.getAttribute('data-nudge')
  if (dom.getAttribute('data-track')) out.track = +dom.getAttribute('data-track')
  if (dom.getAttribute('data-words')) out.wordSpace = cleanWordSpace(dom.getAttribute('data-words'))
  if (dom.getAttribute('data-wnum')) out.wnum = dom.getAttribute('data-wnum')
  if (+dom.getAttribute('data-cols')) out.cols = +dom.getAttribute('data-cols')
  if (dom.getAttribute('data-noln')) out.noLineNum = true
  Object.assign(out, parseFrame(dom))
  return out
}

const tn = tableNodes({
  tableGroup: 'block',
  cellContent: 'paragraph+',
  cellAttributes: {
    background: {
      default: null,
      getFromDOM(dom) {
        return hexColor(dom.style.backgroundColor) || null
      },
      setDOMAttr(value, attrs) {
        if (value) attrs.style = (attrs.style || '') + `background-color: ${value};`
      }
    },
    // יישור אנכי בתא: top / middle / bottom (null – למעלה)
    valign: {
      default: null,
      getFromDOM(dom) {
        const v = dom.style.verticalAlign
        return v === 'middle' || v === 'bottom' ? v : null
      },
      setDOMAttr(value, attrs) {
        if (value) attrs.style = (attrs.style || '') + `vertical-align: ${value};`
      }
    }
  }
})
// גבולות הטבלה (all / outer / inner / horiz / none; null – כל הגבולות, או כמו בקובץ Word שיובא)
// ויישור הטבלה בעמוד (start / center / end; משמעותי כשהטבלה צרה מהעמוד)
const TABLE_LOOK = ['borders', 'align']
tn.table = {
  ...tn.table,
  attrs: Object.fromEntries(TABLE_LOOK.map(k => [k, { default: null }])),
  parseDOM: [
    {
      tag: 'table',
      getAttrs: d => Object.fromEntries(TABLE_LOOK.map(k => [k, d.getAttribute('data-' + k) || null]))
    }
  ],
  toDOM: node => ['table', Object.fromEntries(TABLE_LOOK.map(k => ['data-' + k, node.attrs[k]])), ['tbody', 0]]
}

export const schema = new Schema({
  nodes: {
    doc: { content: 'block+' },
    paragraph: {
      content: 'inline*',
      group: 'block',
      attrs: blockAttrs,
      parseDOM: [
        { tag: 'p', getAttrs: parseBlockAttrs },
        { tag: 'div.blk', getAttrs: parseBlockAttrs }
      ],
      toDOM(node) {
        return ['p', blockDomAttrs(node), 0]
      }
    },
    heading: {
      content: 'inline*',
      group: 'block',
      defining: true,
      attrs: {
        ...blockAttrs,
        level: { default: 1 },
        deco: { default: null },
        numbered: { default: true },
        subtitle: { default: null },
        tpl: { default: null }
      },
      parseDOM: [1, 2, 3, 4, 5, 6].map(l => ({
        tag: 'h' + l,
        getAttrs: d => ({ ...parseBlockAttrs(d), level: Math.min(l, 4), tpl: d.getAttribute('data-tpl') || null })
      })),
      toDOM(node) {
        const a = blockDomAttrs(node)
        a.class += ' hd hd' + node.attrs.level + (node.attrs.deco ? ' deco-' + node.attrs.deco : '')
        if (node.attrs.numbered === false) a['data-nonum'] = '1'
        if (node.attrs.tpl) {
          a['data-tpl'] = node.attrs.tpl
          a['data-tpl-name'] =
            {
              regular: 'רגיל',
              classic: 'ספר קלאסי',
              mb: 'משנה ברורה',
              sa: 'שולחן ערוך',
              gemara: 'דף גמרא',
              parallel: 'טקסט מקביל',
              doc: 'חזרה לתבנית החיבור'
            }[node.attrs.tpl] || node.attrs.tpl
        }
        return ['h' + node.attrs.level, a, 0]
      }
    },
    ordered_list: {
      content: 'list_item+',
      group: 'block',
      attrs: {
        id: { default: null },
        order: { default: 1 },
        kind: { default: 'heb' },
        cont: { default: false },
        ...LIST_ATTRS
      },
      parseDOM: [
        {
          tag: 'ol',
          getAttrs: d => ({
            order: d.hasAttribute('start') ? +d.getAttribute('start') : 1,
            kind: d.getAttribute('data-kind') || 'decimal',
            cont: d.dataset.cont === '1',
            ...parseList(d)
          })
        }
      ],
      toDOM(node) {
        return [
          'ol',
          {
            'data-bid': node.attrs.id,
            'data-kind': node.attrs.kind,
            start: node.attrs.order === 1 ? null : node.attrs.order,
            class: 'lst',
            ...listData(node.attrs)
          },
          0
        ]
      }
    },
    bullet_list: {
      content: 'list_item+',
      group: 'block',
      attrs: { id: { default: null }, ...LIST_ATTRS },
      parseDOM: [{ tag: 'ul', getAttrs: parseList }],
      toDOM(node) {
        return ['ul', { 'data-bid': node.attrs.id, class: 'lst', ...listData(node.attrs) }, 0]
      }
    },
    list_item: {
      content: 'paragraph block*',
      defining: true,
      parseDOM: [{ tag: 'li' }],
      toDOM() {
        return ['li', 0]
      }
    },
    blockquote: {
      content: 'block+',
      group: 'block',
      defining: true,
      attrs: { id: { default: null } },
      parseDOM: [{ tag: 'blockquote' }],
      toDOM(node) {
        return ['blockquote', { 'data-bid': node.attrs.id }, 0]
      }
    },
    divider: {
      // caption = כיתוב במרכז המפריד (נשמר גם מקבצים ישנים)
      group: 'block',
      atom: true,
      selectable: true,
      attrs: { id: { default: null }, kind: { default: 'ornament' }, caption: { default: '' } },
      parseDOM: [
        {
          tag: 'hr',
          getAttrs: d => ({
            kind: d.getAttribute('data-kind') || 'line',
            caption: d.getAttribute('data-caption') || ''
          })
        },
        {
          tag: 'div.dvc',
          getAttrs: d => ({
            kind: d.getAttribute('data-kind') || 'diamond',
            caption: d.getAttribute('data-caption') || ''
          })
        }
      ],
      toDOM(node) {
        return dividerDOM(node)
      }
    },
    word_object: {
      inline: true,
      group: 'inline',
      atom: true,
      selectable: true,
      attrs: {
        key: { default: '' },
        boxParts: { default: null },
        label: { default: '' },
        src: { default: '' },
        w: { default: 0 },
        h: { default: 0 },
        grid: { default: null } // שורה בטבלה שנשמרת כמו במקור (word/tableobject.js)
      },
      leafText: n => n.attrs.label || 'תמונה',
      toDOM(n) {
        if (n.attrs.grid) return tableRowDOM(n)
        const a = n.attrs,
          width = Math.max(0, Math.min(650, Number(a.w) || 0))
        const img = /^data:image\/(png|jpe?g|gif|webp);base64,/i.test(a.src)
        const style = width ? 'width:' + width + 'mm;max-width:100%' : ''
        return img
          ? [
              'span',
              { class: 'word-object wo-image', contenteditable: 'false', title: a.label || 'תמונה מתוך Word', style },
              ['img', { src: a.src, alt: a.label || 'תמונה' }]
            ]
          : [
              'span',
              {
                class: 'word-object wo-box',
                'data-word-object': a.key,
                contenteditable: 'false',
                title: 'לחיצה כפולה לעריכת תיבת טקסט פשוטה',
                style
              },
              a.label || 'תיבת טקסט'
            ]
      }
    },
    // story = תחילת "סיפור" (טקסט של שרשרת מסגרות) בעלון; name = שמו
    page_break: {
      group: 'block',
      atom: true,
      attrs: { id: { default: null }, story: { default: null }, name: { default: null } },
      parseDOM: [
        {
          tag: 'div.pagebreak',
          getAttrs: d => ({ story: d.getAttribute('data-story') || null, name: d.getAttribute('data-name') || null })
        }
      ],
      toDOM(node) {
        return node.attrs.story
          ? [
              'div',
              {
                class: 'pagebreak ly-story',
                'data-bid': node.attrs.id,
                'data-story': node.attrs.story,
                'data-name': node.attrs.name || ''
              }
            ]
          : ['div', { class: 'pagebreak', 'data-bid': node.attrs.id }]
      }
    },
    // מעבר מקטע (doc/sections.js) – המאפיינים חלים על המקטע שאחריו; מעבר טור
    section_break: {
      group: 'block',
      atom: true,
      selectable: true,
      attrs: {
        id: { default: null },
        start: { default: 'page' },
        cols: { default: null },
        colGap: { default: null },
        colRule: { default: null },
        top: { default: null },
        bottom: { default: null },
        inner: { default: null },
        outer: { default: null }
      },
      parseDOM: [
        {
          tag: 'div.sectbreak',
          getAttrs: d => {
            try {
              return JSON.parse(d.getAttribute('data-sect') || '{}')
            } catch {
              return {}
            }
          }
        }
      ],
      toDOM(node) {
        const { id, colRule, ...a } = node.attrs
        if (colRule != null) a.colRule = colRule
        return [
          'div',
          { class: 'sectbreak', 'data-bid': id, 'data-sect': JSON.stringify(a), 'data-label': sectionLabel(a) }
        ]
      } // colRule רק כשיש (שקבצים ישנים לא ישתנו)
    },
    column_break: {
      group: 'block',
      atom: true,
      selectable: true,
      attrs: { id: { default: null } },
      parseDOM: [{ tag: 'div.colbreak' }],
      toDOM(node) {
        return ['div', { class: 'colbreak', 'data-bid': node.attrs.id }]
      }
    },
    // הפניה צולבת (editor/xref.js) – to = מזהה היעד, show = text|num|page, cache = הטקסט האחרון שחושב
    xref: {
      inline: true,
      group: 'inline',
      atom: true,
      selectable: true,
      attrs: { to: { default: null }, show: { default: 'text' }, cache: { default: '' } },
      parseDOM: [
        {
          tag: 'span.xref',
          getAttrs: d => ({
            to: d.getAttribute('data-to'),
            show: d.getAttribute('data-show') || 'text',
            cache: d.textContent
          })
        }
      ],
      toDOM(n) {
        return [
          'span',
          { class: 'xref', 'data-to': n.attrs.to, 'data-show': n.attrs.show, title: 'הפניה צולבת' },
          n.attrs.cache || '?'
        ]
      }
    },
    // ערך במפתח (ui/dialogs/refs.js) – סימון בלתי נראה בהדפסה; term, sub = תת־ערך, see = "ראה"
    index_entry: {
      inline: true,
      group: 'inline',
      atom: true,
      selectable: true,
      attrs: { term: { default: '' }, sub: { default: null }, see: { default: null } },
      parseDOM: [
        {
          tag: 'span.ixe',
          getAttrs: d => ({
            term: d.getAttribute('data-term') || '',
            sub: d.getAttribute('data-sub') || null,
            see: d.getAttribute('data-see') || null
          })
        }
      ],
      toDOM(n) {
        return [
          'span',
          {
            class: 'ixe',
            'data-term': n.attrs.term,
            'data-sub': n.attrs.sub,
            'data-see': n.attrs.see,
            title: 'ערך במפתח: ' + n.attrs.term + (n.attrs.sub ? ' › ' + n.attrs.sub : '')
          }
        ]
      }
    },
    // מפתח עניינים – נבנה מהערכים המסומנים; by = page (עמודי ההדפסה) | seif (לפי הכותרת שלפני הערך)
    index_block: {
      group: 'block',
      atom: true,
      selectable: true,
      attrs: {
        id: { default: null },
        title: { default: 'מפתח עניינים' },
        by: { default: 'page' },
        cols: { default: 2 }
      },
      parseDOM: [
        {
          tag: 'div.ixblock',
          getAttrs: d => ({
            title: d.getAttribute('data-title') || 'מפתח עניינים',
            by: d.getAttribute('data-by') || 'page',
            cols: +d.getAttribute('data-cols') || 2
          })
        }
      ],
      toDOM(n) {
        return [
          'div',
          {
            class: 'ixblock',
            'data-bid': n.attrs.id,
            'data-title': n.attrs.title,
            'data-by': n.attrs.by,
            'data-cols': n.attrs.cols
          }
        ]
      }
    },
    toc: {
      group: 'block',
      atom: true,
      attrs: {
        id: { default: null },
        depth: { default: 2 },
        title: { default: 'תוכן העניינים' },
        pages: { default: true },
        dots: { default: true }
      }, // pages/dots
      parseDOM: [
        {
          tag: 'div.toc',
          getAttrs: d => ({
            depth: +d.getAttribute('data-depth') || 2,
            title: d.getAttribute('data-title') ?? 'תוכן העניינים',
            pages: d.getAttribute('data-pages') !== 'false',
            dots: d.getAttribute('data-dots') !== 'false'
          })
        }
      ],
      toDOM(node) {
        const a = node.attrs
        return [
          'div',
          {
            class: 'toc',
            'data-bid': a.id,
            'data-depth': a.depth,
            'data-title': a.title,
            'data-pages': String(a.pages),
            'data-dots': String(a.dots)
          }
        ]
      }
    },
    image: {
      group: 'block',
      atom: true,
      draggable: true,
      attrs: {
        id: { default: null },
        src: { default: '' },
        ...Object.fromEntries(Object.entries(IMAGE_DEFAULTS).map(([k, v]) => [k, { default: v }])),
        ...PICTURE_ATTRS
      },
      parseDOM: [
        { tag: 'figure.img', getAttrs: d => ImageFigure.parse(d) },
        { tag: 'img[src]', getAttrs: d => ImageFigure.parse(d) }
      ],
      toDOM(node) {
        return ImageFigure.spec(node.attrs)
      }
    },
    // דף שער: עמוד שלם, התוכן במרכז, בלי כותרת רצה ומספר עמוד
    title_page: {
      // look: צורת השער – plain פשוט, frame מסגרת קלאסית, gate שער גמרא (עמודים וקשת), full שער מלא
      content: 'paragraph+',
      group: 'block',
      defining: true,
      isolating: true,
      attrs: { id: { default: null }, look: { default: 'plain' } },
      parseDOM: [
        {
          tag: 'section.titlepage',
          getAttrs: d => ({ id: d.getAttribute('data-bid'), look: d.getAttribute('data-look') || 'plain' })
        }
      ],
      toDOM(node) {
        const lk = node.attrs.look || 'plain'
        return [
          'section',
          {
            class: 'titlepage' + (lk !== 'plain' ? ' tp-' + lk : ''),
            'data-bid': node.attrs.id,
            ...(lk !== 'plain' ? { 'data-look': lk } : {})
          },
          0
        ]
      }
    },
    ...tn,
    text: { group: 'inline' },
    hard_break: {
      inline: true,
      group: 'inline',
      selectable: false,
      parseDOM: [{ tag: 'br' }],
      toDOM() {
        return ['br']
      }
    },
    // ביאור / הערה: צומת מוטבע שתוכנו נשמר בתוכו, עם מזהה ומערכת
    note: {
      inline: true,
      group: 'inline',
      content: 'inline*',
      atom: true,
      // look: עיצוב ידני לכותרת צד אחת – דורס את עיצוב כותרות הצד של החיבור
      attrs: { id: { default: null }, sys: { default: 's1' }, done: { default: false }, look: { default: null } },
      parseDOM: [
        {
          tag: 'span.ky-note',
          getAttrs: d => {
            let look = null
            try {
              look = d.getAttribute('data-look') ? JSON.parse(d.getAttribute('data-look')) : null
            } catch (e) {}
            return {
              id: d.getAttribute('data-nid'),
              sys: d.getAttribute('data-sys'),
              done: d.getAttribute('data-done') === '1',
              look
            }
          }
        }
      ],
      toDOM(node) {
        return [
          'span',
          {
            class: 'ky-note',
            'data-nid': node.attrs.id,
            'data-sys': node.attrs.sys,
            'data-done': node.attrs.done ? '1' : null,
            'data-look': node.attrs.look ? JSON.stringify(node.attrs.look) : null
          },
          0
        ]
      }
    }
  },
  marks: {
    // עוגן טווח של הערה
    anchor: {
      attrs: { nid: { default: null } },
      inclusive: false,
      excludes: '',
      parseDOM: [{ tag: 'span.ky-anchor', getAttrs: d => ({ nid: d.getAttribute('data-anchor') }) }],
      toDOM(m) {
        return ['span', { class: 'ky-anchor', 'data-anchor': m.attrs.nid }, 0]
      }
    },
    // סגנון טקסט בשם חופשי וסגנון תו של Word (doc/textstyles.js). לפני סימוני העיצוב, כדי שיעטוף אותם: עיצוב ישיר על
    // המילה גובר על הסגנון שלה, כמו ב־Word
    wchar: {
      attrs: { id: { default: '' } },
      parseDOM: [{ tag: 'span[data-wc]', getAttrs: d => ({ id: d.getAttribute('data-wc') }) }],
      toDOM(m) {
        return ['span', { 'data-wc': m.attrs.id, class: 'wc-' + m.attrs.id }, 0]
      }
    },
    ...TEXTFX_MARKS, // מסגרת, הצללה, מתאר וצל – עוטפים את שאר העיצוב, כדי שהמסגרת תהיה אחת (doc/textfx.js)
    bold: {
      parseDOM: [
        { tag: 'strong' },
        { tag: 'b', getAttrs: n => n.style.fontWeight != 'normal' && null },
        { style: 'font-weight', getAttrs: v => /^(bold(er)?|[5-9]\d{2,})$/.test(v) && null }
      ],
      toDOM() {
        return ['strong', 0]
      }
    },
    italic: {
      parseDOM: [{ tag: 'i' }, { tag: 'em' }, { style: 'font-style=italic' }],
      toDOM() {
        return ['em', 0]
      }
    },
    underline: FX_MARKS.underline, // סוג וצבע קו (doc/runfx.js)
    strike: FX_MARKS.strike, // גם כפול
    sup: {
      excludes: 'sub',
      parseDOM: [{ tag: 'sup' }],
      toDOM() {
        return ['sup', 0]
      }
    },
    sub: {
      excludes: 'sup',
      parseDOM: [{ tag: 'sub' }],
      toDOM() {
        return ['sub', 0]
      }
    },
    // אפקטים נוספים של גופן (doc/runfx.js)
    hidden: FX_MARKS.hidden,
    raise: FX_MARKS.raise,
    letterspace: FX_MARKS.letterspace,
    caps: FX_MARKS.caps,
    color: {
      attrs: { color: {} },
      parseDOM: [{ style: 'color', getAttrs: v => (hexColor(v) ? { color: hexColor(v) } : false) }],
      toDOM(m) {
        return ['span', { style: 'color:' + m.attrs.color }, 0]
      }
    },
    highlight: {
      attrs: { color: { default: '#fff2a8' } },
      parseDOM: [
        {
          tag: 'mark',
          getAttrs: d => {
            const color = hexColor(d.getAttribute('data-color') || d.style.backgroundColor)
            return color ? { color } : null
          }
        }
      ],
      toDOM(m) {
        return ['mark', { style: 'background:' + m.attrs.color }, 0]
      }
    },
    font: {
      attrs: { family: {} },
      parseDOM: [{ tag: 'span[data-font]', getAttrs: d => ({ family: d.getAttribute('data-font') }) }],
      toDOM(m) {
        return ['span', { 'data-font': m.attrs.family, style: 'font-family:' + cssFont(m.attrs.family) }, 0]
      }
    },
    size: {
      attrs: { pt: {} },
      parseDOM: [{ tag: 'span[data-size]', getAttrs: d => ({ pt: +d.getAttribute('data-size') }) }],
      toDOM(m) {
        return ['span', { 'data-size': m.attrs.pt, style: 'font-size:' + m.attrs.pt + 'pt' }, 0]
      }
    },
    // הקטנה/הגדלה יחסית לגודל הטקסט (למשל סוגריים ותוכנם)
    scale: {
      attrs: { pct: { default: 85 } },
      parseDOM: [{ tag: 'span[data-scale]', getAttrs: d => ({ pct: +d.getAttribute('data-scale') || 85 }) }],
      toDOM(m) {
        return ['span', { 'data-scale': m.attrs.pct, style: 'font-size:' + m.attrs.pct + '%' }, 0]
      }
    },
    // סגנונות תווים תורניים
    // קישור – לכתובת (href) או ליעד בחיבור (to = מזהה בלוק/ביאור). בלי href אמיתי, כדי שלחיצה לא תנווט את חלון התוכנה
    link: {
      attrs: { href: { default: null }, to: { default: null } },
      inclusive: false,
      parseDOM: [
        {
          tag: 'a.ky-link',
          getAttrs: d => ({ href: d.getAttribute('data-href') || null, to: d.getAttribute('data-to') || null })
        },
        {
          tag: 'a[href]',
          getAttrs: d => {
            const h = d.getAttribute('href') || ''
            return /^(https?:|mailto:)/i.test(h) ? { href: h } : false
          }
        }
      ],
      toDOM(m) {
        return [
          'a',
          {
            class: 'ky-link',
            'data-href': m.attrs.href || null,
            'data-to': m.attrs.to || null,
            title: m.attrs.href ? m.attrs.href + ' (Ctrl+לחיצה לפתיחה)' : 'קישור בתוך החיבור (Ctrl+לחיצה למעבר)'
          },
          0
        ]
      }
    },
    // הערת מגיה (doc/comments.js) – טווח טקסט; גוף ההערה ב־meta.settings.comments לפי id. אפשר כמה הערות על אותו טקסט
    comment: {
      attrs: { id: { default: null } },
      inclusive: false,
      excludes: '',
      parseDOM: [{ tag: 'span.ky-cmt', getAttrs: d => ({ id: d.getAttribute('data-cid') }) }],
      toDOM(m) {
        return ['span', { class: 'ky-cmt', 'data-cid': m.attrs.id }, 0]
      }
    },
    dibur: {
      parseDOM: [{ tag: 'span.cs-dibur' }],
      toDOM() {
        return ['span', { class: 'cs-dibur' }, 0]
      }
    },
    source: {
      parseDOM: [{ tag: 'span.cs-source' }],
      toDOM() {
        return ['span', { class: 'cs-source' }, 0]
      }
    },
    quote: {
      parseDOM: [{ tag: 'span.cs-quote' }],
      toDOM() {
        return ['span', { class: 'cs-quote' }, 0]
      }
    },
    spaced: {
      parseDOM: [{ tag: 'span.cs-spaced' }],
      toDOM() {
        return ['span', { class: 'cs-spaced' }, 0]
      }
    },
    rashi: {
      parseDOM: [{ tag: 'span.cs-rashi' }],
      toDOM() {
        return ['span', { class: 'cs-rashi' }, 0]
      }
    },
    // ביאור משולב – נשאר בגוף הטקסט עם גופן וגודל משלו
    inline_note: {
      parseDOM: [{ tag: 'span.cs-inline' }],
      toDOM() {
        return ['span', { class: 'cs-inline' }, 0]
      }
    }
  }
})

export const BLOCK_ATTR_KEYS = Object.keys(blockAttrs)
