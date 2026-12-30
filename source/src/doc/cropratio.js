// @ts-check
// חיתוך ליחס קבוע (ריבוע, 4:3, 16:9…), כמו "יחס גובה-רוחב" בתפריט החיתוך של Word: החלק הגדול ביותר ביחס הזה,
// סביב האמצע של מה שרואים עכשיו. הגודל של פרטי התמונה נשאר, ולכן רוחב התמונה קטן יחד עם החיתוך.

/** רוחב מול גובה @type {Array<[string, string]>} */
export const CROP_RATIOS = [
  ['1:1', 'ריבוע (1:1)'],
  ['3:2', 'לרוחב 3:2'],
  ['4:3', 'לרוחב 4:3'],
  ['16:9', 'לרוחב 16:9'],
  ['2:3', 'לאורך 2:3'],
  ['3:4', 'לאורך 3:4']
]
export const ratioOf = name => {
  const [w, h] = String(name).split(':').map(Number)
  return w / h
}
const tidy = n => Math.round(n * 100) / 100
const clamp = (v, most) => Math.max(0, Math.min(most, v))

// חלוקה של מה שנחתך (באחוזים) בין שני הצדדים, כך שהאמצע נשאר במקומו ככל האפשר
function share(cut, first, second) {
  const start = tidy(clamp((cut + first - second) / 2, cut))
  return [start, tidy(cut - start)]
}
/** היחס של התמונה כולה כפי שהיא נראית @param {any} a */
const wholeRatio = a => a.natW / (a.natH * (a.stretch || 1))
/** חלק הרוחב והגובה שנשארים אחרי החיתוך, 0–1 @param {any} a */
const kept = a => ({
  w: 1 - ((a.cropL || 0) + (a.cropR || 0)) / 100,
  h: 1 - ((a.cropT || 0) + (a.cropB || 0)) / 100
})
function cropOf(a, w, h) {
  const [cropL, cropR] = share(100 * (1 - w), a.cropL || 0, a.cropR || 0),
    [cropT, cropB] = share(100 * (1 - h), a.cropT || 0, a.cropB || 0)
  return { cropT, cropR, cropB, cropL }
}

/** @param {any} a מאפייני התמונה @param {number} want רוחב חלקי גובה */
export function cropToRatio(a, want) {
  if (!a.natW || !a.natH) return null
  const whole = wholeRatio(a),
    w = Math.min(1, want / whole),
    crop = cropOf(a, w, Math.min(1, whole / want))
  return { ...crop, width: (a.width * w) / kept(a).w }
}

/** אחרי גרירה של צד אחד: הצד השני מתאים את עצמו ליחס שנבחר @param {any} a @param {number} want @param {boolean} wide נגרר צד ימין או שמאל */
export function holdRatio(a, want, wide) {
  const now = kept(a),
    whole = wholeRatio(a),
    w = Math.min(1, wide ? now.w : (now.h * want) / whole, want / whole)
  return cropOf(a, w, (w * whole) / want)
}

/** היחס שבו התמונה חתוכה עכשיו, מתוך הרשימה, או '' @param {any} a */
export function ratioName(a) {
  if (!a.natW || !(a.cropT || a.cropR || a.cropB || a.cropL)) return ''
  const now = kept(a),
    r = (wholeRatio(a) * now.w) / now.h
  return CROP_RATIOS.find(([name]) => Math.abs(r / ratioOf(name) - 1) < 0.004)?.[0] || ''
}
