// @ts-check
// צורות, תיבות טקסט, תרשימים וכתב מעוצב בקובץ Word שיוצא מרושם: ב־Word הם תמונות, וההגדרה שלהם שמורה
// בהגדרות החיבור לפי שם התמונה. כאן הם מצוירים מחדש וחוזרים להיות ניתנים לעריכה.
import { renderObject } from '../../objects/render.js'

/** @param {any} ktMeta @returns {Promise<Map<string, any>>} */
export async function readObjects(ktMeta) {
  const out = new Map()
  for (const [name, shape] of Object.entries(ktMeta?.objects || {}))
    try {
      out.set(name, await renderObject(shape))
    } catch (error) {
      console.warn('docx: אובייקט לא שוחזר', name, error)
    }
  return out
}
