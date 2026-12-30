// @ts-check
// נתוני מפתח העניינים – מכל ערך מסומן (index_entry) בגוף ובביאורים.
// כל הופעה זוכרת את הבלוק העליון שבו היא (למספר העמוד אחרי העימוד) ואת הכותרת שלפניה (למפתח "לפי סימן").
// מיון לפי א״ב עברי. המפתח עצמו מצויר ב־doc/indexdom.js.
import { computeNumbering } from '../editor/plugins.js'

const he = new Intl.Collator('he')

/** @typedef {{ bid: string, seif: string, look?: string }} IndexRef look – b ו־i: מספר עמוד מודגש או נטוי */

/** @param {import('prosemirror-model').Node} doc @param {any} meta
 * @returns {{ term: string, see: string | null, refs: IndexRef[], subs: { sub: string, see: string | null, refs: IndexRef[] }[] }[]} */
export function collectIndex(doc, meta) {
  const N = computeNumbering(doc, meta),
    terms = new Map()
  let seif = ''
  doc.forEach(block => {
    if (block.type.name === 'heading')
      seif = (N.heads.get(block.attrs.id) || '').trim() || block.textContent.slice(0, 30)
    block.descendants(n => {
      if (n.type.name !== 'index_entry' || !n.attrs.term.trim()) return true
      const term = n.attrs.term.trim()
      const t = terms.get(term) || { term, see: null, refs: [], subs: new Map() }
      terms.set(term, t)
      const look = (n.attrs.bold ? 'b' : '') + (n.attrs.italic ? 'i' : ''),
        ref = { bid: block.attrs.id, seif, ...(look ? { look } : {}) }
      if (n.attrs.sub && n.attrs.sub.trim()) {
        const k = n.attrs.sub.trim(),
          s = t.subs.get(k) || { sub: k, see: null, refs: [] }
        t.subs.set(k, s)
        if (n.attrs.see) s.see = n.attrs.see
        else s.refs.push(ref)
      } else if (n.attrs.see) t.see = n.attrs.see
      else t.refs.push(ref)
      return false
    })
  })
  return [...terms.values()]
    .sort((a, b) => he.compare(a.term, b.term))
    .map(t => ({ ...t, subs: [...t.subs.values()].sort((a, b) => he.compare(a.sub, b.sub)) }))
}

// מספרים בלי כפילויות, לפי סדר הופעה
export const uniq = a => [...new Set(a)]
