// מספרי עמודים שידועים רק אחרי העימוד – תוכן העניינים (.tocp), הפניה לעמוד (.xref[data-show=page])
// ומפתח עניינים לפי עמוד (.ix-pages[data-bids]). היעד הוא בלוק (data-bid) או ביאור (data-nid);
// העמוד הוא העמוד הראשון שבו היעד מופיע (בלוק שנחצה בין עמודים – העמוד שבו הוא מתחיל).
import { pageLabel } from './engine/pages.js'
import { writeIndexPages } from '../doc/indexdom.js'
import { pageWords } from '../doc/plaintext.js'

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

/** כותב את המספר של הפניה לעמוד, עם המילים שסביבו @param {HTMLElement} el @param {string} num */
export function writePageRef(el, num) {
  const { word, post } = el.dataset
  el.textContent = pageWords({ show: 'page', word: !!word, cache: post }, num)
}

/** ממלא את מספרי העמודים בתוך האלמנטים. pageOfTarget – מזהה → אינדקס העמוד
 * @param {HTMLElement[]} roots @param {any} meta @param {Map<string, number>} pageOfTarget */
export function writeRefPages(roots, meta, pageOfTarget) {
  const label = i => pageLabel(meta, i),
    numberOf = id => (pageOfTarget.has(id) ? label(pageOfTarget.get(id)) : ''),
    all = sel => roots.flatMap(p => [...p.querySelectorAll(sel)])
  for (const x of all('.tocp')) x.textContent = numberOf(x.dataset.target)
  for (const x of all('.xref[data-show="page"]')) writePageRef(x, numberOf(x.dataset.to))
  for (const x of all('.ix-pages[data-bids]')) writeIndexPages(x, pageOfTarget, label)
  return pageOfTarget
}
