// @ts-check
// אזהרה לפני הדפסה של מסמך Word שיש בו ציורים ותיבות שלא יודפסו כמו במסמך, עם מספרי העמודים
import { docState } from '../../ctx/doc.js'
import { confirmDlg } from '../dom.js'
import { services } from '../../ctx/services.js'
import { blanksIn, OBJECTS, OBJECT_TEXT } from '../../doc/objectmark.js'
import { beforeNextPrint, pendingPages } from './pdfprint.js'

const MOST = 10 // מספרי עמודים בהודעה

/** @param {(number | null)[]} pages העמוד של כל פריט, מ־1; ‏null – לא ידוע */
export function unseenText(pages) {
  const known = pages.includes(null) ? [] : [...new Set(pages)].sort((a, b) => Number(a) - Number(b)),
    where = known.length ? ` (עמ׳ ${known.slice(0, MOST).join(', ')}${known.length > MOST ? ' ועוד' : ''})` : ''
  return pages.length === 1
    ? 'פריט אחד לא יודפס כמו ב־Word' + where
    : pages.length + ' פריטים לא יודפסו כמו ב־Word' + where
}

/** הביאור שהמיקום בתוכו @param {any} doc @param {number} pos @returns {string | null} */
function noteAt(doc, pos) {
  const $pos = doc.resolve(pos)
  for (let d = $pos.depth; d > 0; d--) if ($pos.node(d).type.name === 'note') return $pos.node(d).attrs.id
  return null
}

// הציון בעמוד של החיבור עצמו, מכל סוג. בלי רווחים: השורות נחתכות בכל מקום. בעמוד של עותק במקומו תו בלי ציור
const MARK = /\[(?:תמונה|תרשים|צורה|ציור|אובייקט)[^\]]*\]/g
const marksIn = text => blanksIn(text) + (text.replace(/\s+/g, '').match(MARK)?.length || 0)

/** העמוד בתוך פסקה או הערה שנמשכת על כמה עמודים: לפי הציון שלפני המיקום
 * @param {any} node @param {number} offset @param {[number, string][]} parts העמודים שלה והטקסט שלה בכל אחד */
function pageInside(node, offset, parts) {
  const text = node.textBetween(0, Math.min(offset, node.content.size), '', n => (n.attrs.lost ? OBJECT_TEXT : ' '))
  let before = text.match(OBJECTS)?.length || 0
  for (const [page, text] of parts) {
    before -= marksIn(text)
    if (before < 0) return page
  }
  return parts[0][0]
}

/** @typedef {typeof import('../view/pagenow.js')} PageNow */

/** @param {any} result @param {PageNow} now @returns {(pos: number, note: string | null) => number} */
const inBook = (result, now) => (pos, note) => {
  const known = result.pageOf ? now.bookPageAt(result, pos, note) : -1
  if (known >= 0) return known
  // פסקה של הערה, ושורה של טבלה מורכבת, לא תמיד מזוהות בעמוד בשמן. אז לפי מה שמסביב: ההערה, הציון שלה או הטבלה
  const $pos = docState.view.state.doc.resolve(pos)
  for (let d = $pos.depth; d > 0; d--) {
    const { id } = $pos.node(d).attrs
    if (!id) continue
    const key = CSS.escape(id),
      own = `[data-nid="${key}"],[data-bid="${key}"],[data-flow-id="${key}"]`
    const parts = result.els
      .map((p, i) => [i, [...p.querySelectorAll(own)]])
      .filter(([, found]) => found.length)
      // אלמנט שבתוך אלמנט אחר שנמצא כבר נספר בו
      .map(([i, found]) => [
        i,
        found
          .filter(e => !found.some(x => x !== e && x.contains(e)))
          .map(e => e.textContent)
          .join('')
      ])
    if (parts.length) return pageInside($pos.node(d), pos - $pos.start(d), parts)
    const table = result.els.findIndex(p => p.querySelector(`[data-bid^="${key}/t"],[data-flow-id^="${key}/t"]`))
    if (table >= 0) return table
  }
  return -1
}

/** @param {PageNow} now @returns {(pos: number, note: string | null) => number} */
const inWriting = now => (pos, note) => {
  const held = note ? services.pageWrite.pages.findIndex(p => p.notes?.some(n => n.id === note)) : -1
  return held >= 0 ? held : now.pageOfPos(now.writingBreaks(), pos)
}

/** האם להדפיס. השאלה מופיעה רק כשבעמודים שמודפסים יש פריט כזה
 * @param {{ result?: any, template?: boolean, from?: number, to?: number, total?: number, doc?: any }} what
 *   result – עימוד הספר, ובלעדיו דפי הכתיבה; template – עמודים לפי תבנית, שמהם יורד יותר; doc – קטע בלי עמודים
 * @returns {Promise<boolean>} */
export async function askUnseen({ result, template = false, from = 1, to = Infinity, total = 0, doc }) {
  if (!docState.meta?.word) return true
  const { unseenIn } = await import('../../word/wordlayout/copy.js'),
    now = await import('../view/pagenow.js'), // ייבוא רגיל היה סוגר מעגל: העמוד הנוכחי תלוי בדרך ההדפסה
    source = doc || docState.view.state.doc,
    page = result ? inBook(result, now) : inWriting(now),
    only = doc ? null : pendingPages(total)
  const pages = unseenIn(source)
    .filter(item => template || item.kind === 'drawings')
    .map(({ pos }) => (doc ? -1 : page(pos, noteAt(source, pos))))
    .map(at => (at < 0 ? null : at + 1))
    .filter(n => n === null || (n >= from && n <= to && (!only || only.includes(n))))
  if (!pages.length) return true
  const go = await confirmDlg(
    'לפני ההדפסה',
    unseenText(pages) +
      (template
        ? '. במקום ציור יהיה מקום ריק, ומתיבה או מטבלה מורכבת יודפס הטקסט בלבד.'
        : '. במקום ציור יהיה מקום ריק.'),
    'להדפיס בכל זאת'
  )
  if (!go) beforeNextPrint(null)
  return go
}
