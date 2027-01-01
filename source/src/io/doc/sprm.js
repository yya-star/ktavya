// @ts-check
// שינויי העיצוב של Word הישן (sprm): קוד של שני בתים ואחריו ערך, ברצף. הקוד עצמו אומר מה אורך הערך
import { Bytes } from './bytes.js'

/** @typedef {{ op: number, arg: Bytes }} Sprm */

const SIZES = [1, 1, 2, 4, 2, 2, 0, 3]
/** @param {Bytes} bytes @returns {Sprm[]} */
export function sprms(bytes, at = 0) {
  const list = []
  while (at + 2 < bytes.length) {
    const op = bytes.u16(at)
    at += 2
    let size = SIZES[op >> 13]
    if (!size) {
      if (op === 0xd608) {
        size = bytes.u16(at) - 1
        at += 2
      } else if (op === 0xc615 && bytes.u8(at) === 255) {
        const gone = bytes.u8(at + 1)
        size = 2 + gone * 4 + bytes.u8(at + 2 + gone * 4) * 3
        at += 1
      } else {
        size = bytes.u8(at)
        at += 1
      }
    }
    if (size < 0 || at + size > bytes.length) break
    list.push({ op, arg: bytes.slice(at, size) })
    at += size
  }
  return list
}

// בחלק טקסט אפשר לשמור שינוי אחד בצורה מקוצרת: מספר בין 0 ל־127 במקום הקוד ([MS-DOC] 2.9.215)
const SHORT = {
  4: 0x2602,
  5: 0x2461,
  7: 0x2405,
  8: 0x2406,
  9: 0x2407,
  12: 0x260a,
  14: 0x240c,
  24: 0x2416,
  25: 0x2417,
  51: 0x2431,
  65: 0x0800,
  66: 0x0801,
  67: 0x0802,
  71: 0x0806,
  77: 0x2a0c,
  78: 0x0858,
  83: 0x2a33,
  85: 0x0835,
  86: 0x0836,
  87: 0x0837,
  88: 0x0838,
  89: 0x0839,
  90: 0x083a,
  91: 0x083b,
  92: 0x083c,
  94: 0x2a3e,
  98: 0x2a42,
  104: 0x2a48,
  115: 0x2a53,
  116: 0x0854,
  117: 0x0855,
  118: 0x0856,
  120: 0x2640
}
/** @param {number} prm @returns {Bytes | null} */
export function prm0(prm) {
  const op = SHORT[(prm >> 1) & 0x7f]
  return op ? new Bytes(Uint8Array.of(op & 255, op >> 8, prm >> 8)) : null
}
