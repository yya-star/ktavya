// מספרי עמודים שידועים רק אחרי העימוד – תוכן העניינים (.tocp), הפניה לעמוד (.xref[data-show=page])
// ומפתח עניינים לפי עמוד (.ix-pages[data-bids]). היעד הוא בלוק (data-bid) או ביאור (data-nid);
// העמוד הוא העמוד הראשון שבו היעד מופיע (בלוק שנחצה בין עמודים – העמוד שבו הוא מתחיל).
import { pageLabel } from '../doc/pagenumbers.js'
import { isPageField, PAGES_FIELD } from '../doc/pagefield.js'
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

/** מספר העמודים, כפי שהוא מוצג בשדה */
export const pageTotal = (meta, count) => pageLabel(meta, Math.max(0, count - 1))

export function fillRefPages(pages, meta, pageOff = 0) {
  return writeRefPages(pages, meta, targetPages(pages, pageOff))
}

/** כותב את המספר של הפניה לעמוד, עם המילים שסביבו @param {HTMLElement} el @param {string} num */
export function writePageRef(el, num) {
  const { word, post } = el.dataset
  el.textContent = pageWords({ show: 'page', word: !!word, cache: post }, num)
}

/** ממלא את מספרי העמודים בתוך האלמנטים
 * @param {HTMLElement[]} pages @param {any} meta @param {Map<string, number>} pageOfTarget מזהה → אינדקס העמוד
 * @param {{ label: (i: number) => string } | null} [numbers] המספור, כשהוא לא אחיד בכל החיבור (doc/pagenumbers.js)
 * @param {number} [total] מספר העמודים, כש־pages הם רק חלק מהם */
export function writeRefPages(pages, meta, pageOfTarget, numbers = null, total = pages.length) {
  const label = i => (numbers ? numbers.label(i) : pageLabel(meta, i)),
    numberOf = id => (pageOfTarget.has(id) ? label(pageOfTarget.get(id)) : ''),
    all = /** @returns {any[]} */ sel => pages.flatMap(p => [...p.querySelectorAll(sel)])
  for (const x of all('.tocp')) x.textContent = numberOf(x.dataset.target)
  for (const p of pages)
    for (const x of /** @type {NodeListOf<HTMLElement>} */ (p.querySelectorAll('.xref[data-show="page"]'))) {
      const { to } = x.dataset
      writePageRef(
        x,
        isPageField(to) ? label(+p.dataset.page) : to === PAGES_FIELD ? pageTotal(meta, total) : numberOf(to)
      )
    }
  for (const x of all('.ix-pages[data-bids]')) writeIndexPages(x, pageOfTarget, label)
  return pageOfTarget
}
