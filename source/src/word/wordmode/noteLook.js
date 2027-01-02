// @ts-check
// גופן וגודל שנקבעו ישירות בתוך הערה במסמך Word: העורך מציג אותם, ולכן הרשומה של ההערה זוכרת מה היה בקובץ. בהמרה לחיבור
// רושם הם לא עוברים, כי שם המראה של הביאורים נקבע בסגנון; מה שהמשתמש קבע בעצמו נשאר
import { noteSig } from '../wordimport.js'
import { byRef, isShownOnly, slimJSON } from '../../doc/lateattrs.js'
import { contentRecord } from './contentPatch.js'

/** @typedef {import('prosemirror-model').Node} PMNode */
/** @typedef {import('prosemirror-model').Mark} Mark */
/** look – הסימונים שבאו מהקובץ; plain – התוכן בלעדיהם, לטקסט שעובר מההערה לגוף (moved.js)
 * @typedef {{ look: string[], plain: any[] }} NoteLook */

const isLook = (/** @type {Mark} */ m) => m.type.name === 'font' || m.type.name === 'size'
// גופן של הערכה מזוהה לפי ההפניה, גם אחרי שגופני הערכה הוחלפו
const keyOf = (/** @type {Mark} */ m) => JSON.stringify(byRef(slimJSON(m.toJSON())))

/** הרשומה של הערה בפתיחה @param {PMNode} note @param {string} xml ריצת הציון @param {string} sys */
export function noteRecord(note, xml, sys) {
  const look = new Set(note.children.flatMap(c => c.marks.filter(isLook).map(keyOf))),
    record = [noteSig(note), xml, contentRecord(note), sys]
  if (!look.size) return record
  const plain = note.type.create(
    note.attrs,
    note.children.map(c => c.mark(c.marks.filter(m => !isLook(m))))
  )
  return [...record, { look: [...look], plain: contentRecord(plain) }]
}

/** @param {import('prosemirror-state').Transaction} tr @param {PMNode} note @param {number} at המקום של ההערה ב־tr
 * @param {any[] | undefined} record */
export function dropFileLook(tr, note, at, record) {
  const look = /** @type {NoteLook | undefined} */ (record?.[4])?.look
  note.forEach((c, from) => {
    for (const m of c.marks)
      if (isShownOnly(m) || look?.includes(keyOf(m))) tr.removeMark(at + 1 + from, at + 1 + from + c.nodeSize, m)
  })
}

/** מאפיינים שהעורך לא הציג בהערה: סגנון תו, ובמסמך שנפתח בגרסה שעוד לא קראה אותם גם הגופן והגודל
 * @param {{ noteLook?: boolean }} pkg */
export const unseenInNote = pkg => ['rStyle', ...(pkg.noteLook ? [] : IN_NOTE)]
export const IN_NOTE = ['rFonts', 'sz', 'szCs']
