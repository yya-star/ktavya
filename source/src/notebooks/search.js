// @ts-check
// חיפוש בכל דפי המחברת ובקבצים המקושרים אליה. הקבצים נקראים אחד אחד, כדי שהחלון יגיב ואפשר יהיה להפסיק.
import { TextSelection } from 'prosemirror-state'
import { docState } from '../ctx/doc.js'
import { search } from '../ui/shell/findMatches.js'
import { parseBytes } from '../ui/shell/findfolder.js'
import { openNoteById } from '../editor/notes.js'
import * as files from './files.js'
import { tabOf } from './pages.js'

// כמו בחלון החיפוש הרגיל: בלי להקפיד על ניקוד, וגם בתוך ביאורים
const OPTIONS = { nikud: true, punct: false, cs: false, word: false, regex: false, notes: true, finals: false }
const KEPT = 40
/** @type {Map<string, Awaited<ReturnType<typeof parseBytes>>>} */
const kept = new Map()

/** @param {{ path: string, mtime?: number }} page */
async function content(page) {
  const tab = tabOf(page.path)
  if (tab) return { doc: tab === docState.tab ? docState.view.state.doc : tab.state.doc, meta: tab.meta }
  // לקובץ מקושר אין כאן תאריך, ולכן הוא נקרא בכל פעם
  const key = page.mtime ? page.path + '|' + page.mtime : ''
  const had = key && kept.get(key)
  if (had) return had
  const parsed = await parseBytes(page.path, /** @type {any} */ (await files.peek(page.path)))
  if (key) kept.set(key, parsed)
  if (kept.size > KEPT) kept.delete(kept.keys().next().value)
  return parsed
}

/** @template {{ path: string, title: string, mtime?: number }} P
 * @param {P[]} pages @param {string} q @param {() => boolean} going
 * @returns {AsyncGenerator<{ page: P, hits: any[], unread: boolean }>} */
export async function* searchPages(pages, q, going) {
  for (const page of pages) {
    await new Promise(done => setTimeout(done))
    if (!going()) return
    let hits = [],
      unread = false
    try {
      const { doc, meta } = await content(page)
      if (doc) hits = search(doc, q, OPTIONS, meta)
      else unread = true
    } catch {
      unread = true
    }
    if (!going()) return
    yield { page, hits, unread }
  }
}

/** מעבר לתוצאה במסמך שנפתח. המקום מחושב שוב, כי המסמך יכול להשתנות מאז החיפוש
 * @param {string} q @param {number} i */
export function showHit(q, i) {
  const view = docState.view,
    hit = search(view.state.doc, q, OPTIONS, docState.meta)[i]
  if (!hit) return
  if (hit.nid) return openNoteById(hit.nid)
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, hit.from, hit.to)).scrollIntoView())
  view.focus()
}
