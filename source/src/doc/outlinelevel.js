// @ts-check
// רמת חלוקה – כותרת לפי הרמה שלה, ופסקה רגילה עם outline (1–4) כמו כותרת באותה רמה:
// בחלונית המבנה ובתוכן העניינים (ברושם וב־Word). 0 = לא בתוכן העניינים
import { finalText, hasChanges } from '../editor/track/resolve.js'

const levelOf = n =>
  n.type.name === 'heading'
    ? n.attrs.level
    : n.type.name === 'paragraph' && n.attrs.outline
      ? Math.min(4, Math.max(1, +n.attrs.outline))
      : 0
/** כותרת שכל הטקסט שלה נמחק במעקב אחר שינויים אינה מופיעה */
export const tocLevel = n => (hasChanges(n) && !finalText(n) && n.textContent ? 0 : levelOf(n))
