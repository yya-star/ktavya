// @ts-check
// כותרת עליונה ותחתונה בפריסת הדפסה כמו ב־Word (w:pgMar w:header / w:footer):
// head – המרחק מהקצה העליון של הדף לראש הכותרת העליונה; foot – מהקצה התחתון לתחתית הכותרת התחתונה (מספר העמוד).
// כמו ב־Word: כותרת שגבוהה מהמקום שיש לה (שוליים פחות המרחק) דוחפת את הטקסט, ולכן היא לא עולה עליו לעולם.
// חיבור חדש: 12.5 מ״מ (ברירת המחדל של Word). חיבור בלי הערכים: המיקום הקודם של הכותרת והמספר, לתאימות.
export const HF_DEFAULT = 12.5
/** מספר העמוד בחיבור חדש – קרוב לקצה התחתון (מ״מ מהקצה לתחתית המספר) */
export const FOOT_NEW = 7
export const NUM_H = 4.9 // גובה שורת מספר העמוד (10.5pt) במ״מ – רק לחישוב המקום הישן

export function hfEdges(P) {
  const top = P.top ?? 20,
    bottom = P.bottom ?? 20
  return {
    head: P.headerEdge ?? Math.max(4, top - 11),
    foot: P.footerEdge ?? Math.max(4, bottom - 5 - NUM_H)
  }
}

/** חיבור חדש בפריסת הדפסה: המרחקים של Word */
export function setWordEdges(P) {
  if (P.headerEdge == null) P.headerEdge = HF_DEFAULT
  if (P.footerEdge == null) P.footerEdge = FOOT_NEW
}

/** השוליים בפועל (מ״מ), כמו ב־Word: הגוף מתחיל אחרי הכותרת אם היא גבוהה מהשוליים. hH/fH – גובה הכותרות במ״מ (0 = אין) */
export function bodyMargins(P, hH, fH) {
  const e = hfEdges(P),
    top = P.top ?? 20,
    bottom = P.bottom ?? 20
  const gap = 0.5 // חצי מ״מ, שהקו של הכותרת לא ייגע בשורה הראשונה
  return { top: hH ? Math.max(top, e.head + hH + gap) : top, bottom: fH ? Math.max(bottom, e.foot + fH + gap) : bottom }
}

/** המרחק של הכותרת העליונה מראש הדף בעימוד הספר. edgesOwn – נקבע במפורש בחלון; אחרת לפי המרחק מהטקסט.
 * top – השוליים העליונים, ו־unit – כמה הם במ״מ אחד */
export const bookHead = (P, top = P.top, unit = 1) =>
  P.edgesOwn && P.headerEdge != null ? P.headerEdge * unit : top - (P.headerGap ?? 9) * unit
/** המרחק של הכותרת התחתונה (מספר העמוד) מתחתית הדף בעימוד הספר */
export const bookFoot = P => (P.edgesOwn && P.footerEdge != null ? P.footerEdge : (P.footerGap ?? 3.5))
/** יש כותרת או מספר עמוד בראש הדף או בתחתיתו @param {any} P @param {'top' | 'bottom'} part */
export const hasHead = (P, part) => !!(P.hfZones || (part === 'top' && P.header) || (P.pageNum || '').startsWith(part))
