// @ts-check
// בודק עקביות – הפניות וקישורים שהיעד שלהם נמחק, גרשיים/גרש בשתי צורות באותו חיבור, רווח כפול ורווח לפני סימן פיסוק.
// פונקציה טהורה על המסמך: מחזירה ממצאים עם עריכות מוכנות ({from,to,text}); ההחלה והתצוגה – ב"בדיקה לפני הדפסה" (ui/pages/preflight.js).
import { sourcesOf } from './sources.js'
import { listTargets } from './targets.js'
import { inlineChange } from '../editor/track/marks.js'
import { isDocField, isField } from './pagefield.js'

const HEB = 'א-ת',
  MARKS = '֑-ׇ'
// ראשי תיבות: גרשיים לפני האות האחרונה (רש"י / רש״י); קיצור: גרש אחרי אות (ר' / ר׳)
const GERSH2 = new RegExp(`(?<=[${HEB}][${MARKS}]*)("|״)(?=[${HEB}])`, 'g')
const GERSH1 = new RegExp(`(?<=[${HEB}][${MARKS}]*)('|׳)(?![${HEB}])`, 'g')
const DOUBLE = / {2,}/g
const BEFORE_PUNCT = / +([,.;:!?)])/g // התיקון מעביר את הרווח לאחרי הסימן ("כתב ,וגם" → "כתב, וגם")

/**
 * @typedef {{ from: number, to: number, text: string }} Edit
 * @typedef {{ sev: 'warn' | 'info', msg: string, pos: number, edits?: Edit[], fixLabel?: string }} Finding
 */

/** @param {import('prosemirror-model').Node} doc @param {any} meta @returns {Finding[]} */
export function consistency(doc, meta) {
  /** @type {Finding[]} */
  const out = []
  // הפניות וקישורים פנימיים שהיעד שלהם לא קיים
  const ids = new Set(listTargets(doc, meta).map(t => t.id)),
    sources = new Set(sourcesOf(meta).map(s => s.id))
  doc.descendants((n, pos) => {
    if (inlineChange(n, 'del')) return false
    if (n.type.name === 'xref' && n.attrs.to && !isField(n.attrs.to) && !isDocField(n.attrs.to) && !ids.has(n.attrs.to))
      out.push({ sev: 'warn', msg: 'הפניה ליעד שנמחק' + (n.attrs.cache ? ': ' + n.attrs.cache : ''), pos })
    if (n.type.name === 'cite' && !sources.has(n.attrs.src))
      out.push({ sev: 'warn', msg: 'ציטוט ממקור שנמחק מרשימת המקורות', pos })
    if (n.isText)
      for (const m of n.marks)
        if (m.type.name === 'link' && m.attrs.to && !ids.has(m.attrs.to))
          out.push({ sev: 'warn', msg: 'קישור פנימי ליעד שנמחק: ' + (n.text || '').slice(0, 30), pos })
    return true
  })
  // גרשיים וגרש: שתי צורות באותו חיבור → איחוד לצורה הנפוצה
  for (const [re, ascii, heb, name] of /** @type {const} */ ([
    [GERSH2, '"', '״', 'גרשיים'],
    [GERSH1, "'", '׳', 'גרש']
  ])) {
    /** @type {{[k: string]: Edit[]}} */
    const by = { [ascii]: [], [heb]: [] }
    doc.descendants((n, pos) => {
      if (inlineChange(n, 'del')) return false
      if (!n.isText) return true
      for (const m of (n.text || '').matchAll(re))
        by[m[1]].push({ from: pos + (m.index || 0), to: pos + (m.index || 0) + 1, text: '' })
      return false
    })
    const a = by[ascii].length,
      h = by[heb].length
    if (a && h) {
      const to = h >= a ? heb : ascii,
        from = to === heb ? ascii : heb
      out.push({
        sev: 'info',
        msg: `${name} בשתי צורות: ${h} כסימן עברי (${heb}) ו־${a} מהמקלדת (${ascii})`,
        pos: by[from][0].from,
        edits: by[from].map(e => ({ ...e, text: to })),
        fixLabel: `הכול ב־${to}`
      })
    }
  }
  // רווחים
  /** @type {Edit[]} */
  const dbl = [],
    punct = []
  doc.descendants((n, pos) => {
    if (inlineChange(n, 'del')) return false
    if (!n.isText) return true
    const t = n.text || ''
    for (const m of t.matchAll(DOUBLE))
      dbl.push({ from: pos + (m.index || 0), to: pos + (m.index || 0) + m[0].length, text: ' ' })
    for (const m of t.matchAll(BEFORE_PUNCT)) {
      const at = (m.index || 0) + m[0].length,
        next = t[at]
      punct.push({ from: pos + (m.index || 0), to: pos + at, text: m[1] + (next && !/\s/.test(next) ? ' ' : '') })
    }
    return false
  })
  if (dbl.length)
    out.push({ sev: 'info', msg: `רווח כפול (${dbl.length})`, pos: dbl[0].from, edits: dbl, fixLabel: 'לרווח אחד' })
  if (punct.length)
    out.push({
      sev: 'info',
      msg: `רווח לפני סימן פיסוק (${punct.length})`,
      pos: punct[0].from,
      edits: punct,
      fixLabel: 'תיקון'
    })
  return out
}

/** מחיל עריכות על עסקה, מהסוף להתחלה (המיקומים לא זזים), ושומר את העיצוב של הטקסט */
/** @param {import('prosemirror-state').Transaction} tr @param {Edit[]} edits */
export function applyEdits(tr, edits) {
  for (const e of [...edits].sort((x, y) => y.from - x.from)) {
    if (e.text) tr.replaceWith(e.from, e.to, tr.doc.type.schema.text(e.text, tr.doc.nodeAt(e.from)?.marks))
    else tr.delete(e.from, e.to)
  }
  return tr
}
