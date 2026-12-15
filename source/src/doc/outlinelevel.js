// @ts-check
// רמת חלוקה – כותרת לפי הרמה שלה, ופסקה רגילה עם outline (1–4) כמו כותרת באותה רמה:
// בחלונית המבנה ובתוכן העניינים (בכתביא וב־Word). 0 = לא בתוכן העניינים
export const tocLevel = n =>
  n.type.name === 'heading'
    ? n.attrs.level
    : n.type.name === 'paragraph' && n.attrs.outline
      ? Math.min(4, Math.max(1, +n.attrs.outline))
      : 0
