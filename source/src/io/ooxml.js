// @ts-check
// היחידות ומרחבי השמות של קובצי Word, במקום אחד: twips (1/20 נקודה) לדף, לשוליים ולטבלאות, ו־EMU לתמונות.
// משותף לקריאה (io/docx), לכתיבה (io/export) ולתיקון של מסמך Word (word/wordmode).

export const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
export const R_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'

export const TWIPS_PER_MM = 1440 / 25.4
/** @param {number} mm */
export const twips = mm => Math.round((mm * 1440) / 25.4)
/** במ״מ, עם ספרה אחת אחרי הנקודה @param {any} value */
export const twipsToMm = value => Math.round((Number(value) * 254) / 1440) / 10 || 0

export const EMU_PER_MM = 36000
export const EMU_PER_PT = 12700
