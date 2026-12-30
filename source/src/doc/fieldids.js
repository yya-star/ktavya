// @ts-check
// שדה בתוך הטקסט הוא הפניה לעמוד שהיעד שלה מתחיל ב־@ (doc/pagefield.js): "@page:מזהה" – מספר העמוד, "@pages" – מספר העמודים
export const PAGE_FIELD = '@page:'
export const PAGES_FIELD = '@pages'
/** @param {string | null | undefined} to */
export const isPageField = to => !!to && to.startsWith(PAGE_FIELD)
/** @param {string | null | undefined} to */
export const isField = to => isPageField(to) || to === PAGES_FIELD
