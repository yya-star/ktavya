// @ts-check
// מה שידוע רק אחרי שכל העמודים מוכנים, במנוע הקודם: באיזה עמוד מתחיל כל מקטע, ומכאן מספרי העמודים והכותרות
import { computeNumbering } from '../../editor/plugins.js'
import { pageNumbers, variedPages } from '../../doc/pagenumbers.js'
import { targetPages, writeRefPages } from '../refpages.js'

/** @param {HTMLElement[]} pages @param {import('prosemirror-model').Node} doc @param {any} meta
 * @param {boolean} [refs] ההפניות לעמודים עוד לא מולאו */
export async function finishBook(pages, doc, meta, refs = false) {
  const { PageFinish } = await import('../flow/pagefinish.js')
  let numbers = null
  if (refs || variedPages(doc, meta)) {
    const pageOf = targetPages(pages),
      { heads } = computeNumbering(doc, meta)
    numbers = pageNumbers(doc, meta, { pageOf, heads, count: pages.length })
    writeRefPages(pages, meta, pageOf, numbers)
  }
  PageFinish.runningHeads(pages, meta, numbers)
}
