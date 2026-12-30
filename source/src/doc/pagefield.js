// @ts-check
// שדה בתוך הטקסט: מספר העמוד שבו הוא נמצא, או מספר העמודים בחיבור. זו הפניה לעמוד (xref) שהיעד שלה הוא השדה עצמו, ולכן
// היא נמדדת, מצוירת ומתעדכנת כמו כל הפניה. לכל שדה "מספר העמוד" מזהה משלו, כי לכל אחד יש עמוד אחר
import { newId } from '../util.js'
import { PAGE_FIELD, PAGES_FIELD } from './fieldids.js'
import { schema } from './schema.js'

export * from './fieldids.js'

/** @param {'page' | 'pages'} kind @param {string} [cache] */
export const fieldNode = (kind, cache = '') =>
  schema.nodes.xref.create({ to: kind === 'page' ? PAGE_FIELD + newId() : PAGES_FIELD, show: 'page', cache })
