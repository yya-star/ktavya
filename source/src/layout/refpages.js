// מספרי עמודים שידועים רק אחרי העימוד – תוכן העניינים (.tocp), הפניה לעמוד (.xref[data-show=page])
// ומפתח עניינים לפי עמוד (.ix-pages[data-bids]). היעד הוא בלוק (data-bid) או ביאור (data-nid);
// העמוד הוא העמוד הראשון שבו היעד מופיע (בלוק שנחצה בין עמודים – העמוד שבו הוא מתחיל).
import { pageLabel } from './engine/pages.js'

// מפה: מזהה → אינדקס העמוד (כולל pageOff)
export function targetPages(pages, pageOff = 0) {
  const pageOfTarget = new Map()
  pages.forEach((p, i) => {
    for (const e of p.querySelectorAll('[data-bid],[data-nid]')) {
      const id = e.dataset.bid || e.dataset.nid
      if (id && !pageOfTarget.has(id)) pageOfTarget.set(id, pageOff + i)
    }
  })
  return pageOfTarget
}

export function fillRefPages(pages, meta, pageOff = 0) {
  return writeRefPages(pages, meta, targetPages(pages, pageOff))
}

// pageOfTarget – מפה: מזהה → אינדקס העמוד
export function writeRefPages(pages, meta, pageOfTarget) {
  const lab = i => pageLabel(meta, i)
  const all = sel => pages.flatMap(p => [...p.querySelectorAll(sel)])
  for (const x of all('.tocp'))
    x.textContent = pageOfTarget.has(x.dataset.target) ? lab(pageOfTarget.get(x.dataset.target)) : ''
  for (const x of all('.xref[data-show="page"]'))
    x.textContent = pageOfTarget.has(x.dataset.to) ? lab(pageOfTarget.get(x.dataset.to)) : '?'
  for (const x of all('.ix-pages[data-bids]')) {
    const nums = [
      ...new Set(
        x.dataset.bids
          .split(' ')
          .filter(b => pageOfTarget.has(b))
          .map(b => pageOfTarget.get(b))
      )
    ].sort((a, b) => a - b)
    x.textContent = nums.length ? ', ' + nums.map(lab).join(', ') : ''
  }
  return pageOfTarget
}
