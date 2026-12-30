// @ts-check
// מה נכנס לתוכן העניינים ולרשימת האיורים. אותן רשומות בכל המנועים, בעורך ובייצוא.
import { tocLevel } from './outlinelevel.js'
import { listCaptions } from './captions.js'
import { plainText } from './plaintext.js'

/** @typedef {{ id: string, level: number, text: string, of?: string }} TocEntry of – התווית, כשזה כיתוב ולא כותרת */

/** כל הרשומות שהבלוקים שבחיבור צריכים; ריק כשאין בו תוכן עניינים
 * @param {import('prosemirror-model').Node} doc @param {any} meta @param {{ heads: Map<string, string>, paras?: Map<string, string> }} num
 * @returns {TocEntry[]} */
export function tocEntries(doc, meta, num) {
  let heads = false,
    captions = false
  doc.forEach(n => {
    if (n.type.name !== 'toc') return
    if (n.attrs.of) captions = true
    else heads = true
  })
  return [...(heads ? headings(doc, num) : []), ...(captions ? captionEntries(doc, meta) : [])]
}

/** @param {import('prosemirror-model').Node} doc @param {{ heads: Map<string, string>, paras?: Map<string, string> }} num @returns {TocEntry[]} */
export function headings(doc, num) {
  /** @type {TocEntry[]} */
  const out = []
  doc.forEach(n => {
    const level = tocLevel(n)
    if (!level) return
    const before = (num.heads.get(n.attrs.id) || num.paras?.get(n.attrs.id) || '').trim()
    out.push({ id: n.attrs.id, level, text: (before ? before + ' ' : '') + plainText(n) })
  })
  return out
}

/** @param {import('prosemirror-model').Node} doc @param {any} meta @returns {TocEntry[]} */
const captionEntries = (doc, meta) =>
  listCaptions(doc, meta).map(c => ({ id: c.id, level: 1, text: c.text, of: c.label }))

/** הרשומות של בלוק אחד @param {any} a מאפייני הצומת @param {TocEntry[]} entries */
export const entriesFor = (a, entries) =>
  entries.filter(e => (a.of ? e.of === a.of : !e.of && e.level <= (a.depth || 2)))
