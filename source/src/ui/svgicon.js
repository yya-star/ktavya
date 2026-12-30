// @ts-check
// העטיפה של סמל שמצויר ברושם, ברשת של 24×24. הציורים עצמם – בקובץ סמלים לכל נושא (pageicons, reficons, view/icons…).
// הקו, העובי והצבע נקבעים ב־CSS (‎.ki, styles/01-base.css)

/** מה שהפקודה מוסיפה או משנה, בסמל שמראה את התוצאה */
export const BLUE = 'var(--ic-blue, var(--om-ink, currentColor))'

/** @param {string} body */
export const icon = body => `<svg class="ki" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${body}</svg>`
