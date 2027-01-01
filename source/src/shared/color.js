// © רושם
// @ts-check
/** צבע שכבר שמור במסמך: רק #rrggbb עובר, באותיות קטנות, וכל ערך אחר מוחלף ב־or
 * @template T @param {unknown} value @param {T} [or] @returns {string | T} */
export const okColor = (value, or = /** @type {any} */ (null)) =>
  typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : or
