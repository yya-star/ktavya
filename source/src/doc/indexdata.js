// @ts-check
// נתוני מפתח העניינים – מכל ערך מסומן (index_entry) בגוף ובביאורים.
// כל הופעה זוכרת את הבלוק העליון שבו היא (למספר העמוד אחרי העימוד) ואת הכותרת שלפניה (למפתח "לפי סימן").
// מיון לפי א״ב עברי. המפתח עצמו מצויר ב־layout/engine/serialize.js, ומספרי העמודים ב־layout/refpages.js.
import { computeNumbering } from '../editor/plugins.js'

const he = new Intl.Collator('he')

// [{ term, see, refs: [{ bid, seif }], subs: [{ sub, see, refs }] }]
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
      const ref = { bid: block.attrs.id, seif }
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
