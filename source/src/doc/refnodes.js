// @ts-check
// הצמתים שהתוכנה ממלאת: הפניה צולבת, מספר של כיתוב, ציטוט ממקור, ערך במפתח, מפתח העניינים, תוכן העניינים (וגם רשימת
// איורים) ורשימת המקורות. מה שמוצג נשמר ב־cache (doc/autofields.js) או נבנה בעימוד (layout/engine/serialize.js).
import { isDocField, isField } from './fieldids.js'
import { late } from './lateattrs.js'
import { cleanNumbered } from './captions.js'
import { cleanLevelLooks, tocShell } from './toclook.js'
import { pageWords } from './plaintext.js'

const flag = v => (v ? '1' : null)
const json = text => {
  try {
    return JSON.parse(text || 'null')
  } catch {
    return null
  }
}

/** @type {Record<string, import('prosemirror-model').NodeSpec>} */
export const REF_NODES = {
  // הפניה צולבת (editor/xref.js) – to = מזהה היעד, show = text|num|body|page|dir, cache = הטקסט האחרון שחושב;
  // rel = תוספת "לעיל" או "להלן", word = "עמוד" לפני המספר, link = Ctrl+לחיצה עוברת ליעד
  xref: {
    inline: true,
    group: 'inline',
    atom: true,
    selectable: true,
    attrs: {
      to: { default: null },
      show: { default: 'text' },
      cache: { default: '' },
      ...late('xref', { rel: { default: false }, word: { default: false }, link: { default: true } })
    },
    parseDOM: [
      {
        tag: 'span.xref',
        getAttrs: d => {
          const show = d.getAttribute('data-show') || 'text'
          return {
            to: d.getAttribute('data-to'),
            show,
            cache: d.getAttribute('data-post') ?? (show === 'page' ? '' : d.textContent),
            rel: d.hasAttribute('data-rel'),
            word: d.hasAttribute('data-word'),
            link: !d.hasAttribute('data-nolink')
          }
        }
      }
    ],
    toDOM: n => [
      'span',
      { ...xrefData(n.attrs), title: fieldTitle(n.attrs.to) },
      pageWords(n.attrs, '') || n.attrs.cache || '?'
    ]
  },
  // המספר בכיתוב של טבלה (doc/captions.js)
  seq: {
    inline: true,
    group: 'inline',
    atom: true,
    selectable: true,
    attrs: { label: { default: '' }, fmt: { default: 'num' }, chap: { default: false }, n: { default: '' } },
    parseDOM: [
      {
        tag: 'span.capno',
        getAttrs: d => ({ ...cleanNumbered({ ...d.dataset, chap: d.dataset.chap === '1' }), n: d.textContent })
      }
    ],
    toDOM: ({ attrs: a }) => [
      'span',
      { class: 'capno', 'data-label': a.label, 'data-fmt': a.fmt, 'data-chap': flag(a.chap) },
      a.n || '?'
    ]
  },
  // ציטוט ממקור (doc/sources.js)
  cite: {
    inline: true,
    group: 'inline',
    atom: true,
    selectable: true,
    attrs: { src: { default: '' }, page: { default: '' }, cache: { default: '' } },
    parseDOM: [
      {
        tag: 'span.cite',
        getAttrs: d => ({
          src: d.getAttribute('data-src') || '',
          page: d.getAttribute('data-page') || '',
          cache: d.textContent
        })
      }
    ],
    toDOM: ({ attrs: a }) => ['span', { class: 'cite', 'data-src': a.src, 'data-page': a.page || null }, a.cache || '?']
  },
  bib_block: {
    group: 'block',
    atom: true,
    selectable: true,
    attrs: {
      id: { default: null },
      title: { default: 'רשימת מקורות' },
      all: { default: false },
      cache: { default: [] }
    },
    parseDOM: [
      {
        tag: 'div.bibl',
        getAttrs: d => ({
          title: d.getAttribute('data-title') ?? 'רשימת מקורות',
          all: d.hasAttribute('data-all'),
          cache: [...d.querySelectorAll('.bib-row')].map(r => r.textContent)
        })
      }
    ],
    toDOM: ({ attrs: a }) => [
      'div',
      { class: 'bibl doc-font', 'data-bid': a.id, 'data-title': a.title, 'data-all': flag(a.all) },
      ...(a.title ? [['div', { class: 'bib-title' }, a.title]] : []),
      ...(a.cache.length
        ? a.cache.map(row => ['div', { class: 'bib-row' }, row])
        : [['div', { class: 'ix-empty' }, 'אין עדיין ציטוטים בטקסט']])
    ]
  },
  // ערך במפתח (ui/dialogs/indexdlg.js) – סימון בלתי נראה בהדפסה; term, sub = תת־ערך, see = "ראה"; bold ו־italic – המספר
  index_entry: {
    inline: true,
    group: 'inline',
    atom: true,
    selectable: true,
    attrs: {
      term: { default: '' },
      sub: { default: null },
      see: { default: null },
      ...late('index_entry', { bold: { default: false }, italic: { default: false } })
    },
    parseDOM: [
      {
        tag: 'span.ixe',
        getAttrs: d => ({
          term: d.getAttribute('data-term') || '',
          sub: d.getAttribute('data-sub') || null,
          see: d.getAttribute('data-see') || null,
          bold: d.hasAttribute('data-bold'),
          italic: d.hasAttribute('data-italic')
        })
      }
    ],
    toDOM: ({ attrs: a }) => [
      'span',
      {
        class: 'ixe',
        'data-term': a.term,
        'data-sub': a.sub,
        'data-see': a.see,
        'data-bold': flag(a.bold),
        'data-italic': flag(a.italic),
        title: 'ערך במפתח: ' + a.term + (a.sub ? ' › ' + a.sub : '')
      }
    ]
  },
  // מפתח עניינים – נבנה מהערכים המסומנים; by = page (עמודי ההדפסה) | seif (לפי הכותרת שלפני הערך); letters = אות לפני
  // כל קבוצה, runin = תת־ערכים באותה שורה, ranges = עמודים רצופים כטווח
  index_block: {
    group: 'block',
    atom: true,
    selectable: true,
    attrs: {
      id: { default: null },
      title: { default: 'מפתח עניינים' },
      by: { default: 'page' },
      cols: { default: 2 },
      ...late('index_block', { letters: { default: false }, runin: { default: false }, ranges: { default: false } })
    },
    parseDOM: [
      {
        tag: 'div.ixblock',
        getAttrs: d => ({
          title: d.getAttribute('data-title') || 'מפתח עניינים',
          by: d.getAttribute('data-by') || 'page',
          cols: +d.getAttribute('data-cols') || 2,
          letters: d.hasAttribute('data-letters'),
          runin: d.hasAttribute('data-runin'),
          ranges: d.hasAttribute('data-ranges')
        })
      }
    ],
    toDOM: ({ attrs: a }) => [
      'div',
      {
        class: ixClass(a),
        'data-bid': a.id,
        'data-title': a.title,
        'data-by': a.by,
        'data-cols': a.cols,
        'data-letters': flag(a.letters),
        'data-runin': flag(a.runin),
        'data-ranges': flag(a.ranges)
      }
    ]
  },
  // תוכן עניינים; of = תווית של כיתובים: רשימת איורים או טבלאות במקום כותרות. המראה – doc/toclook.js
  toc: {
    group: 'block',
    atom: true,
    attrs: {
      id: { default: null },
      depth: { default: 2 },
      title: { default: 'תוכן העניינים' },
      pages: { default: true },
      dots: { default: true },
      ...late('toc', {
        of: { default: null },
        leader: { default: null },
        inline: { default: false },
        frame: { default: true },
        levels: { default: null }
      })
    },
    parseDOM: [
      {
        tag: 'div.toc',
        getAttrs: d => ({
          depth: +d.getAttribute('data-depth') || 2,
          title: d.getAttribute('data-title') ?? 'תוכן העניינים',
          pages: d.getAttribute('data-pages') !== 'false',
          dots: d.getAttribute('data-dots') !== 'false',
          of: d.getAttribute('data-of') || null,
          leader: d.getAttribute('data-leader') || null,
          inline: d.hasAttribute('data-inline'),
          frame: !d.hasAttribute('data-noframe'),
          levels: cleanLevelLooks(json(d.getAttribute('data-levels')))
        })
      }
    ],
    toDOM: ({ attrs: a }) => [
      'div',
      {
        ...tocShell(a),
        'data-bid': a.id,
        'data-depth': a.depth,
        'data-title': a.title,
        'data-pages': String(a.pages),
        'data-dots': String(a.dots),
        'data-of': a.of,
        'data-leader': a.leader,
        'data-inline': flag(a.inline),
        'data-noframe': flag(a.frame === false),
        'data-levels': a.levels ? JSON.stringify(a.levels) : null
      }
    ]
  }
}

/** מפתח שנוצר עם האפשרויות החדשות – בגופן של הטקסט; מפתח קיים נשאר כמו שהיה @param {any} a */
export const ixClass = a => 'ixblock' + (a.letters || a.runin || a.ranges ? ' doc-font' : '')

/** @param {string | null} to */
const fieldTitle = to => (isDocField(to) ? 'שדה שמתעדכן לבד' : isField(to) ? 'שדה: מספר עמוד' : 'הפניה צולבת')

/** המאפיינים של ההפניה בדף; pre ו־post – מה שסביב מספר העמוד (layout/refpages.js) @param {any} a */
export const xrefData = a => ({
  class: 'xref',
  'data-to': a.to,
  'data-show': a.show,
  'data-rel': flag(a.rel),
  'data-word': flag(a.word),
  'data-nolink': flag(!a.link),
  'data-post': a.show === 'page' && a.cache ? a.cache : null
})
