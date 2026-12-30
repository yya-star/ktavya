// @ts-check
// מעקב אחר שינויים – איך שינוי נשמר במסמך.
//   טקסט, ביאור ומעבר שורה: סימן ins (נוסף) או del (נמחק), עם המחבר והזמן.
//   פסקה: tc.ins / tc.del – סוף הפסקה (¶) נוסף או נמחק, כמו ב־Word: כשהוא יורד, הפסקה מתחברת לבאה אחריה.
//   תמונה, מפריד, תוכן עניינים, טבלה ושורת טבלה: tc.ins / tc.del – כל הבלוק נוסף או נמחק.
// שינויי עיצוב אינם נרשמים.
import { late } from '../../doc/lateattrs.js'

/** block – בפסקה שהשוואת מסמכים (editor/compare) סימנה: הפסקה כולה נוספה או נמחקה, ולא רק הסוף שלה
 * @typedef {{ author: string, date: string, block?: boolean }} Stamp */
/** @typedef {{ ins?: Stamp, del?: Stamp }} BlockChange */

export const KINDS = /** @type {const} */ (['ins', 'del'])

// בלוקים שהשינוי חל על כולם; בפסקה ובכותרת השינוי חל על סוף הפסקה
const WHOLE = [
  'divider',
  'page_break',
  'section_break',
  'column_break',
  'index_block',
  'toc',
  'bib_block',
  'image',
  'table',
  'table_row'
]
const TRACKED = ['paragraph', 'heading', ...WHOLE]
export const isWhole = node => WHOLE.includes(node.type.name)

const COLORS = 8
/** צבע קבוע לכל מחבר, לפי השם (styles/57-track.css) @param {string} author */
export function authorColor(author) {
  let sum = 0
  for (const ch of String(author || '')) sum = (sum * 31 + ch.charCodeAt(0)) % 9973
  return sum % COLORS
}
const look = (kind, author) => `tc-${kind} tc-a${authorColor(author)}`

const mark = kind => ({
  attrs: { author: { default: '' }, date: { default: '' } },
  // טקסט שנכתב בהמשך הוספה הוא חלק ממנה; טקסט שנכתב אחרי מחיקה אינו מחוק
  inclusive: kind === 'ins',
  parseDOM: [
    {
      tag: `${kind}.tc-${kind}`,
      priority: 60, // לפני del שמודבק מבחוץ, שנקרא כקו חוצה
      getAttrs: dom => ({ author: dom.getAttribute('data-author') || '', date: dom.getAttribute('datetime') || '' })
    }
  ],
  toDOM: ({ attrs }) => [
    kind,
    { class: look(kind, attrs.author), 'data-author': attrs.author || null, datetime: attrs.date || null },
    0
  ]
})
export const TRACK_MARKS = { ins: mark('ins'), del: mark('del') }

/** @param {BlockChange} tc */
function blockData(tc) {
  const kind = tc.del ? 'del' : 'ins',
    author = tc[kind]?.author || ''
  return { 'data-tc': kind, 'data-tc-color': String(authorColor(author)) }
}

const isAttrs = part => part && typeof part === 'object' && !Array.isArray(part) && part.nodeType == null && !part.dom

/** מוסיף לצמתים בסכמה את המאפיין tc ואת הציון שלו ב־DOM. ההעתקה מנקה את השינויים, ולכן הוא לא נקרא משם
 * @template {Record<string, any>} T @param {T} nodes @returns {T} */
export function withTrack(nodes) {
  const out = /** @type {Record<string, any>} */ ({ ...nodes })
  for (const name of TRACKED) {
    const { toDOM, attrs, ...spec } = out[name]
    out[name] = {
      ...spec,
      attrs: { ...attrs, ...late(name, { tc: { default: null } }) },
      toDOM(node) {
        const dom = toDOM(node),
          { tc } = node.attrs
        if (!tc || !Array.isArray(dom)) return dom
        const [tag, first, ...rest] = dom
        return isAttrs(first) ? [tag, { ...first, ...blockData(tc) }, ...rest] : [tag, blockData(tc), ...dom.slice(1)]
      }
    }
  }
  return /** @type {any} */ (out)
}

/** @param {any} node @param {'ins' | 'del'} kind @returns {Stamp | null} */
export const inlineChange = (node, kind) => node.marks.find(m => m.type.name === kind)?.attrs || null
/** @param {any} node @param {'ins' | 'del'} kind @returns {Stamp | null} */
export const blockChange = (node, kind) => node.attrs.tc?.[kind] || null
/** @param {any} node @param {'ins' | 'del'} kind @returns {Stamp | null} */
export const changeOf = (node, kind) => (node.isInline ? inlineChange(node, kind) : blockChange(node, kind))

/** tc אחרי הוספה או הסרה של סוג אחד; null כשלא נשאר שינוי
 * @param {BlockChange | null} tc @param {'ins' | 'del'} kind @param {Stamp | null} stamp */
export function setChange(tc, kind, stamp) {
  const next = { ...tc }
  if (stamp) next[kind] = stamp
  else delete next[kind]
  return next.ins || next.del ? next : null
}
