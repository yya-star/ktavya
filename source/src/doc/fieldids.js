// @ts-check
// שדה בתוך הטקסט הוא הפניה שהיעד שלה מתחיל ב־@: "@page:מזהה" – מספר העמוד, "@pages" – מספר העמודים (doc/pagefield.js),
// והאחרים – פרטי המסמך והתאריך (doc/docfields.js)
export const PAGE_FIELD = '@page:'
export const PAGES_FIELD = '@pages'
export const DATE_FIELD = '@date:'
export const DATE_FIELD_EN = '@date-en:'
/** @param {string | null | undefined} to */
export const isPageField = to => !!to && to.startsWith(PAGE_FIELD)
/** שדה שמציג מספר שידוע רק אחרי העימוד @param {string | null | undefined} to */
export const isField = to => isPageField(to) || to === PAGES_FIELD
/** @param {string} to */
export const isDateField = to => to.startsWith(DATE_FIELD) || to.startsWith(DATE_FIELD_EN)
/** פרט של המסמך או תאריך: הטקסט שלו שמור בשדה עצמו @param {string | null | undefined} to */
export const isDocField = to => !!to && to.startsWith('@') && !isField(to)
