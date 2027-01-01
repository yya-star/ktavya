// @ts-check
// קריאה בטוחה מתוך זרם בתים (little-endian): מחוץ לתחום מתקבל 0, כי בקבצים פגומים יש מיקומים שגויים

export class Bytes {
  /** @param {Uint8Array} data */
  constructor(data) {
    this.data = data
    this.view = new DataView(data.buffer, data.byteOffset, data.byteLength)
    this.length = data.length
  }
  has(at, n) {
    return at >= 0 && at + n <= this.length
  }
  u8(at) {
    return this.has(at, 1) ? this.data[at] : 0
  }
  u16(at) {
    return this.has(at, 2) ? this.view.getUint16(at, true) : 0
  }
  i16(at) {
    return this.has(at, 2) ? this.view.getInt16(at, true) : 0
  }
  u32(at) {
    return this.has(at, 4) ? this.view.getUint32(at, true) : 0
  }
  i32(at) {
    return this.has(at, 4) ? this.view.getInt32(at, true) : 0
  }
  /** @param {number} at @param {number} n */
  slice(at, n) {
    const from = Math.max(0, Math.min(at, this.length))
    return new Bytes(this.data.subarray(from, Math.max(from, Math.min(from + n, this.length))))
  }
  /** טקסט UTF-16 באורך n תווים */
  text(at, n) {
    let s = ''
    for (let i = 0; i < n && this.has(at + i * 2, 2); i++) s += String.fromCharCode(this.u16(at + i * 2))
    return s
  }
}

/** טבלת PLC: ‏n+1 מיקומים ואחריהם n רשומות בגודל קבוע
 * @param {Bytes} part @param {number} size @returns {{ cps: number[], item: (i: number) => Bytes, count: number }} */
export function plc(part, size) {
  let count = Math.max(0, Math.floor((part.length - 4) / (4 + size)))
  const cps = Array.from({ length: part.length >= 4 ? count + 1 : 0 }, (_, i) => part.i32(i * 4))
  const start = (count + 1) * 4
  // מיקומים שלא בסדר עולה הם סוף החלק השמיש של הטבלה
  for (let i = 1; i < cps.length; i++)
    if (cps[i] < cps[i - 1]) {
      count = i - 1
      cps.length = i
      break
    }
  return { cps, count, item: i => part.slice(start + i * size, size) }
}

/** המקום האחרון ברשימה ממוינת שערכו אינו גדול מ־value; ‎-1 – אין @param {ArrayLike<number>} list @param {number} value */
export function lastAtMost(list, value, length = list.length) {
  let low = 0,
    high = length
  while (low < high) {
    const mid = (low + high) >> 1
    if (list[mid] <= value) low = mid + 1
    else high = mid
  }
  return low - 1
}

const UNSAFE =
  /[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g
const NAMED = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }
/** טקסט לתוך XML, בלי תווים שאסורים בו @param {string} text */
export const xml = text =>
  String(text)
    .replace(UNSAFE, '')
    .replace(/[&<>"]/g, c => NAMED[c])
