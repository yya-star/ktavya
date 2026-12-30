// @ts-check
// כל מה שהתוכנה ממלאת בטקסט לפי שאר החיבור: מספרי כיתובים, הפניות, ציטוטים ורשימת המקורות. התוצאה נשמרת בצומת עצמו,
// ולכן כל המנועים, ההדפסה והייצוא מציגים אותה בלי חישוב נוסף. נקרא ברגע של שקט (editor/xref.js), ובפקודות שמוסיפות
// או מעבירות – באותו צעד, כדי שהביטול יחזיר הכול יחד.
import { captionUpdates } from './captions.js'
import { sourceUpdates } from './sources.js'
import { xrefUpdates } from './targets.js'

/** @param {import('prosemirror-state').Transaction} tr @param {any} meta */
export function settleFields(tr, meta) {
  // הפניה מצטטת מספר של כיתוב, ולכן היא אחרונה
  for (const updates of [captionUpdates, sourceUpdates, xrefUpdates])
    for (const { pos, attrs } of updates(tr.doc, meta))
      for (const [name, value] of Object.entries(attrs)) tr.setNodeAttribute(pos, name, value)
  return tr
}
