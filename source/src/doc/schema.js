// סכמת המסמך של ״רושם״
import { dividerAttrs, dividerDOM } from './dividers.js'
import { sectionLabel } from './sections.js'
import { hexColor } from './colors.js'
import { hangOf } from './hangindent.js'
import { FRAME_ATTRS, frameCss, frameData, parseFrame } from './paraframe.js'
import { cleanWordSpace, spacingCss } from './spacing.js'
import { LIST_ATTRS, listData, parseList } from './listattrs.js'
import { LIST_MARK, cleanItem, itemLook } from './flatlist.js'
import { Schema } from 'prosemirror-model'
import { tableNodes } from 'prosemirror-tables'
import { ImageFigure, IMAGE_DEFAULTS } from '../editor/figure.js'
import { PICTURE_ATTRS } from '../editor/picturefx.js'
import { FX_MARKS } from './runfx.js'
import { TEXTFX_MARKS } from './textfx.js'
import { REF_NODES } from './refnodes.js'
import { LANG_MARK } from './textlang.js'
import { tableRowDOM } from '../word/tableobject.js'
import { INLINE_PICTURE } from './inlinepicture.js'
import { formulaDOM } from './formula.js'
import { late, slimAttrs } from './lateattrs.js'
import { placeLook } from './placelook.js'
import { FITS, parseRow, rowDOM } from './tablesize.js'
import { TRACK_MARKS, withTrack } from '../editor/track/marks.js'
import { cleanArt } from '../shared/ornaments/titleart.js'
import { cellAttributes, parseTableLook, tableLookDOM, TABLE_ATTRS } from './tableattrs.js'

/** מאפיין שנשמר כ־JSON @param {HTMLElement} d @param {string} name */
const jsonAttr = (d, name) => {
  try {
    return JSON.parse(d.getAttribute(name) || 'null')
  } catch {
    return null
  }
}

const CAP_ID = /^[a-z]{2,16}$/
// מאפייני פסקה משותפים. ערך null פירושו ״לפי הסגנון״
const blockAttrs = {
  id: { default: null },
  style: { default: null }, // מזהה סגנון פסקה
  align: { default: null }, // justify | right | left | center
  lastCenter: { default: null }, // שורה אחרונה במרכז
  indent2: { default: null }, // הזחת שורה שנייה עד המילה השנייה, או הזחה תלויה לפי הטקסט (doc/hangindent.js)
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
  ...late(['paragraph', 'heading'], {
    noLineNum: { default: null }, // true – בלי מספור שורות (doc/pagedecor.js)
    cap: { default: null } // במסמך Word: הפסקה היא האות הפותחת של זו שאחריה – { lines, margin? } (word/dropcap.js)
  })
}

// צבע או גופן שבא מערכת הנושא של מסמך Word: ההפניה עצמה (word/wordmode/docLook.js). מתחיל ב־= – עיצוב שכתוב בקובץ (ownLook.js)
const REF = (/** @type {string} */ type) => late(type, { ref: { default: null } })
// במסמך Word: סוף המקטע שבפסקה, כשהוא אינו כמו בקובץ (word/wordmode/sectionList.js). אינו עיצוב של הפסקה, ולא עובר בהעתקה
const SECT = late(['paragraph', 'heading', 'image', 'page_break'], { sect: { default: null } })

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
  if (a.indent2 != null) attrs['data-indent2'] = hangOf(a.indent2) ? a.indent2 : a.indent2 ? '1' : '0'
  if (a.lead != null) attrs['data-lead'] = String(a.lead)
  if (a.dropcap) attrs['data-dropcap'] = a.dropcap === true ? '1' : String(a.dropcap)
  if (a.dropcap && CAP_ID.test(a.capLook || '')) attrs['data-cap'] = a.capLook
  if (a.ending) attrs['data-ending'] = a.ending
  if (a.keepNext) attrs['data-keepnext'] = '1'
  if (a.ctxSpace != null) attrs['data-ctx'] = a.ctxSpace ? '1' : '0'
  if (a.widow != null) attrs['data-widow'] = a.widow ? '1' : '0'
  if (a.mirror) attrs['data-mirror'] = '1'
  if (a.outline) attrs['data-outline'] = String(a.outline)
  if (a.cols) attrs['data-cols'] = String(a.cols)
  if (a.noLineNum) attrs['data-noln'] = '1'
  if (a.cap) attrs['data-wcap'] = a.cap.lines + (a.cap.margin ? ' margin' : '')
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

/** פסקה שהיא פריט ברשימה: התווית וההזחה נוספות למראה שלה */
function itemAttrs(li, attrs) {
  if (!li) return attrs
  const { cls, label, css } = itemLook(li)
  return {
    ...attrs,
    class: attrs.class + ' ' + cls,
    'data-label': label,
    'data-li': JSON.stringify(cleanItem(li)),
    style: [attrs.style, ...css].filter(Boolean).join(';')
  }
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
  const indent2 = dom.getAttribute('data-indent2')
  if (indent2) out.indent2 = hangOf(indent2) ? indent2 : indent2 === '1'
  if (dom.getAttribute('data-lead')) out.lead = +dom.getAttribute('data-lead')
  if (dom.getAttribute('data-dropcap')) {
    const d = dom.getAttribute('data-dropcap')
    out.dropcap = d === '1' ? true : +d || true
    const cap = dom.getAttribute('data-cap') || ''
    if (dom.localName === 'p' && CAP_ID.test(cap)) out.capLook = cap
  }
  if (dom.getAttribute('data-ending')) out.ending = dom.getAttribute('data-ending')
  if (['rtl', 'ltr', 'auto'].includes(dom.getAttribute('dir'))) out.dir = dom.getAttribute('dir')
  if (dom.getAttribute('data-break')) out.breakBefore = dom.getAttribute('data-break')
  if (dom.getAttribute('data-keep')) out.keepTogether = true
  if (dom.getAttribute('data-keepnext')) out.keepNext = true
  if (dom.getAttribute('data-nudge')) out.nudge = +dom.getAttribute('data-nudge')
  if (dom.getAttribute('data-track')) out.track = +dom.getAttribute('data-track')
  if (dom.getAttribute('data-words')) out.wordSpace = cleanWordSpace(dom.getAttribute('data-words'))
  if (dom.getAttribute('data-wnum')) out.wnum = dom.getAttribute('data-wnum')
  if (+dom.getAttribute('data-cols')) out.cols = +dom.getAttribute('data-cols')
  if (dom.getAttribute('data-noln')) out.noLineNum = true
  const cap = dom.getAttribute('data-wcap')?.match(/^(\d\d?)( margin)?$/)
  if (cap) out.cap = cap[2] ? { lines: +cap[1], margin: true } : { lines: +cap[1] }
  Object.assign(out, parseFrame(dom))
  if (dom.dataset.li) out.li = parseItem(dom.dataset.li)
  return out
}
function parseItem(text) {
  try {
    return cleanItem(JSON.parse(text))
  } catch {
    return null
  }
}

const tn = tableNodes({
  tableGroup: 'block',
  cellContent: 'paragraph+',
  cellAttributes
})
tn.table = {
  ...tn.table,
  attrs: { ...TABLE_ATTRS, ...late('table', { fit: { default: null } }) },
  parseDOM: [
    {
      tag: 'table',
      getAttrs: d => ({ ...parseTableLook(d), fit: FITS.includes(d.dataset.fit) ? d.dataset.fit : null })
    }
  ],
  toDOM: node => ['table', { ...tableLookDOM(node.attrs), 'data-fit': node.attrs.fit }, ['tbody', 0]]
}
// גובה השורה והאם היא יכולה להימשך לעמוד הבא (doc/tablesize.js)
tn.table_row = {
  ...tn.table_row,
  attrs: late('table_row', { height: { default: null }, rule: { default: null }, split: { default: false } }),
  parseDOM: [{ tag: 'tr', getAttrs: parseRow }],
  toDOM: node => /** @type {[string, ...any[]]} */ (['tr', rowDOM(node.attrs), 0])
}

export const schema = new Schema({
  nodes: withTrack({
    doc: { content: 'block+' },
    paragraph: {
      content: 'inline*',
      group: 'block',
      // capLook – מסגרת לאות הפתיחה (ornaments/data/caps.js); li – פריט ברשימה, בתא של טבלה (doc/flatlist.js)
      attrs: { ...blockAttrs, ...SECT, ...late('paragraph', { capLook: { default: null }, li: { default: null } }) },
      parseDOM: [
        { tag: 'p', getAttrs: parseBlockAttrs },
        { tag: 'div.blk', getAttrs: parseBlockAttrs }
      ],
      toDOM(node) {
        return ['p', itemAttrs(node.attrs.li, blockDomAttrs(node)), 0]
      }
    },
    heading: {
      content: 'inline*',
      group: 'block',
      defining: true,
      attrs: {
        ...blockAttrs,
        ...SECT,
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
      // caption = כיתוב במרכז המפריד (נשמר גם מקבצים ישנים); width – אחוז מהשורה, scale – גודל, under – הכיתוב מתחת
      group: 'block',
      atom: true,
      selectable: true,
      attrs: {
        id: { default: null },
        kind: { default: 'ornament' },
        caption: { default: '' },
        ...late('divider', {
          color: { default: null },
          width: { default: null },
          scale: { default: 1 },
          under: { default: false }
        })
      },
      parseDOM: [
        { tag: 'hr', getAttrs: d => dividerAttrs(d, 'line') },
        { tag: 'div.dvc', getAttrs: d => dividerAttrs(d, 'diamond') }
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
        lost: { default: false }, // תמונה שאי אפשר להציג. label הוא הציון שבמקומה
        grid: { default: null }, // שורה בטבלה שנשמרת כמו במקור (word/tableobject.js)
        ...late('word_object', {
          math: { default: false }, // נוסחה: מה שמוצג ממנה (doc/formula.js); true – מדריך פונטי, שעומד בשורה כמוה
          ruby: { default: null }, // [המילים, הטקסט הקטן שמעליהן] (io/docx/ruby.js)
          place: { default: null } // מקום, גודל וגלישה שנקבעו לציור (word/wordmode/drawingPlace.js)
        })
      },
      leafText: n => n.attrs.label || 'תמונה',
      toDOM(n) {
        if (n.attrs.grid) return tableRowDOM(n)
        const a = n.attrs,
          width = Math.max(0, Math.min(650, Number(a.w) || 0))
        if (a.ruby)
          return [
            'span',
            { class: 'word-object wo-math wo-ruby', contenteditable: 'false', title: 'מדריך פונטי' },
            ['ruby', String(a.ruby[0]), ['rt', String(a.ruby[1])]] // מהלוח יכול להגיע גם מה שאינו טקסט
          ]
        if (a.math) return formulaDOM(a.math, a.label)
        const img = /^data:image\/(png|jpe?g|gif|webp);base64,/i.test(a.src)
        const placed = placeLook(a.place),
          style = (width ? 'width:' + width + 'mm;max-width:100%' : '') + placed.style
        if (a.lost) {
          const height = Math.min(200, Number(a.h) || 0)
          return [
            'span',
            {
              class: 'word-object wo-lost' + placed.cls,
              contenteditable: 'false',
              title: 'הפריט נשאר בקובץ, ומוצג ומודפס ב״עמודי Word״. בעימוד אחר המקום שלו ריק.',
              style: style + (height ? ';min-height:' + height + 'mm' : '')
            },
            a.label
          ]
        }
        return img
          ? [
              'span',
              {
                class: 'word-object wo-image' + placed.cls,
                contenteditable: 'false',
                title: a.label || 'תמונה מתוך Word',
                style
              },
              ['img', { src: a.src, alt: a.label || 'תמונה' }]
            ]
          : [
              'span',
              {
                class: 'word-object wo-box' + placed.cls,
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
      attrs: { id: { default: null }, story: { default: null }, name: { default: null }, ...SECT },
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
        outer: { default: null },
        ...late('section_break', {
          w: { default: null },
          h: { default: null },
          pnFmt: { default: null },
          pnStart: { default: null },
          pnHide: { default: null },
          hf: { default: null }
        })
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
        const { id, colRule, ...rest } = node.attrs,
          a = slimAttrs('section_break', rest)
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
    list_mark: LIST_MARK, // המספר של שורה בביאור (doc/flatlist.js)
    ...REF_NODES, // הפניות, כיתובים, ציטוטים, מפתח ותוכן עניינים (doc/refnodes.js)
    image: {
      group: 'block',
      atom: true,
      draggable: true,
      attrs: {
        id: { default: null },
        src: { default: '' },
        ...Object.fromEntries(Object.entries(IMAGE_DEFAULTS).map(([k, v]) => [k, { default: v }])),
        ...PICTURE_ATTRS,
        ...SECT,
        // cap – מספור הכיתוב (doc/captions.js); place – מקום, גודל וגלישה שנקבעו לה במסמך Word (word/wordmode/drawingPlace.js);
        // drawn – הציור המקורי שלה בקובץ Word (word/wordmode/pictureKeep.js)
        ...late('image', { cap: { default: null }, place: { default: null }, drawn: { default: null } })
      },
      parseDOM: [
        {
          tag: 'figure.img',
          // המזהה – כדי שהפניה לתמונה שנגזרה והודבקה תמצא אותה
          getAttrs: d => {
            const a = ImageFigure.parse(d)
            return a && { ...a, id: d.getAttribute('data-bid') || null }
          }
        },
        { tag: 'img[src]', getAttrs: d => ImageFigure.parse(d) }
      ],
      toDOM(node) {
        return ImageFigure.spec(node.attrs)
      }
    },
    inline_image: INLINE_PICTURE, // תמונה בתוך שורה או תא (doc/inlinepicture.js)
    // דף שער: עמוד שלם, התוכן במרכז, בלי כותרת רצה ומספר עמוד
    title_page: {
      // look: צורת השער – plain פשוט, frame מסגרת קלאסית, gate שער גמרא (עמודים וקשת), full שער מלא
      content: 'paragraph+',
      group: 'block',
      defining: true,
      isolating: true,
      // art: עיטור מהספרייה (ornaments/titleart.js). כשיש עיטור הוא בא במקום הציור של look
      attrs: { id: { default: null }, look: { default: 'plain' }, ...late('title_page', { art: { default: null } }) },
      parseDOM: [
        {
          tag: 'section.titlepage',
          getAttrs: d => ({
            id: d.getAttribute('data-bid'),
            look: d.getAttribute('data-look') || 'plain',
            art: cleanArt(jsonAttr(d, 'data-art'))
          })
        }
      ],
      toDOM(node) {
        const lk = node.attrs.look || 'plain',
          art = cleanArt(node.attrs.art)
        return [
          'section',
          {
            class:
              'titlepage' +
              (art ? ' tp-art' + (art.place ? ' tp-' + art.place : '') : lk !== 'plain' ? ' tp-' + lk : ''),
            'data-bid': node.attrs.id,
            ...(lk !== 'plain' ? { 'data-look': lk } : {}),
            ...(art ? { 'data-art': JSON.stringify(art) } : {})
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
      // col – "מעבר טור" בתוך פסקה של מסמך Word: מה שאחריו עומד בראש הטור הבא (ui/pages/pagewrite/wordcols.js)
      attrs: late('hard_break', { col: { default: null } }),
      parseDOM: [{ tag: 'br', getAttrs: d => ({ col: d.hasAttribute('data-col') || null }) }],
      toDOM: n => ['br', n.attrs.col ? { 'data-col': '' } : {}]
    },
    // ביאור / הערה: צומת מוטבע שתוכנו נשמר בתוכו, עם מזהה ומערכת
    note: {
      inline: true,
      group: 'inline',
      content: 'inline*',
      atom: true,
      // look: עיצוב ידני לכותרת צד אחת – דורס את עיצוב כותרות הצד של החיבור
      attrs: {
        id: { default: null },
        sys: { default: 's1' },
        done: { default: false },
        look: { default: null },
        ...late('note', { mark: { default: null } }) // סימן משלה במקום המספר, למשל ✡
      },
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
              look,
              mark: d.getAttribute('data-mark') || null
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
            'data-look': node.attrs.look ? JSON.stringify(node.attrs.look) : null,
            'data-mark': node.attrs.mark
          },
          0
        ]
      }
    }
  }),
  marks: {
    ...TRACK_MARKS, // מעקב אחר שינויים (editor/track)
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
    lang: LANG_MARK, // שפת ההגהה (doc/textlang.js)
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
      attrs: { color: {}, ...REF('color') },
      parseDOM: [
        { tag: 'span[data-color-ref]', getAttrs: d => ({ color: hexColor(d.style.color), ref: d.dataset.colorRef }) },
        { style: 'color', getAttrs: v => (hexColor(v) ? { color: hexColor(v) } : false) }
      ],
      toDOM(m) {
        return ['span', { style: 'color:' + m.attrs.color, 'data-color-ref': m.attrs.ref }, 0]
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
      attrs: { family: {}, ...REF('font') },
      parseDOM: [
        {
          tag: 'span[data-font]',
          getAttrs: d => ({ family: d.getAttribute('data-font'), ref: d.getAttribute('data-font-ref') })
        }
      ],
      toDOM(m) {
        const { family, ref } = m.attrs
        return ['span', { 'data-font': family, 'data-font-ref': ref, style: 'font-family:' + cssFont(family) }, 0]
      }
    },
    size: {
      attrs: { pt: {}, ...REF('size') },
      parseDOM: [
        {
          tag: 'span[data-size]',
          getAttrs: d => ({ pt: +d.getAttribute('data-size'), ref: d.getAttribute('data-size-ref') })
        }
      ],
      toDOM(m) {
        const { pt, ref } = m.attrs
        return ['span', { 'data-size': pt, 'data-size-ref': ref, style: 'font-size:' + pt + 'pt' }, 0]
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
