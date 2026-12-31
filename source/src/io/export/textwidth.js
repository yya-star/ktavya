// @ts-check
// רוחב טקסט בנקודות, לייצוא ל־Word: הזחת שורה שנייה, הכיתוב של מפריד ועיטור של כותרת. בלי DOM – הערכה לפי מספר האותיות
/** @type {CanvasRenderingContext2D | null} */
let measureCtx = null
/** @param {string} text @param {string} font @param {number} size @param {boolean} [bold] */
export function measurePt(text, font, size, bold = false) {
  const pt = size || 12
  if (typeof document === 'undefined') return text.length * pt * 0.5
  measureCtx ||= document.createElement('canvas').getContext('2d')
  measureCtx.font = `${bold ? 'bold ' : ''}${pt}pt "${font || 'Frank Ruhl Libre'}", serif`
  return measureCtx.measureText(text).width * 0.75
}
