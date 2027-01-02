// @ts-check
// הפעולות שמהן בנויה ההצפנה של Word לפי [MS-OFFCRYPTO], במה שהדפדפן נותן (WebCrypto)

/** ההצפנה או מבנה הקובץ אינם כאלה שרושם יודע לפתוח */
export class SealError extends Error {}

/** @param {(Uint8Array | number[])[]} parts */
export function join(...parts) {
  const out = new Uint8Array(parts.reduce((sum, p) => sum + p.length, 0))
  let at = 0
  for (const part of parts) {
    out.set(part, at)
    at += part.length
  }
  return out
}
/** @param {number} value */
export const le32 = value => Uint8Array.of(value, value >>> 8, value >>> 16, value >>> 24)
/** @param {Uint8Array} a @param {Uint8Array} b */
export const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i])
/** @param {number} size */
export const random = size => crypto.getRandomValues(new Uint8Array(size))

/** @param {string} text */
export function utf16(text) {
  const out = new Uint8Array(text.length * 2)
  for (let i = 0; i < text.length; i++) {
    out[i * 2] = text.charCodeAt(i)
    out[i * 2 + 1] = text.charCodeAt(i) >> 8
  }
  return out
}

/** @param {string} name @param {Uint8Array<ArrayBuffer>} bytes */
export const hash = async (name, bytes) => new Uint8Array(await crypto.subtle.digest(name, bytes))

/** הגיבוב החוזר של הסיסמה, שמאט ניסיון של סיסמאות רבות
 * @param {string} name @param {Uint8Array} salt @param {string} password @param {number} rounds */
export async function spin(name, salt, password, rounds) {
  let value = await hash(name, join(salt, utf16(password)))
  const block = new Uint8Array(4 + value.length),
    count = new DataView(block.buffer)
  for (let i = 0; i < rounds; i++) {
    count.setUint32(0, i, true)
    block.set(value, 4)
    value = new Uint8Array(await crypto.subtle.digest(name, block))
  }
  return value
}

/** @param {Uint8Array} bytes @param {number} size מקוצר, או מושלם בתו שקבוע בתקן */
export function fit(bytes, size) {
  const out = new Uint8Array(size).fill(0x36)
  out.set(bytes.subarray(0, size))
  return out
}

/** @param {Uint8Array<ArrayBuffer>} key */
export const aesKey = key => crypto.subtle.importKey('raw', key, 'AES-CBC', false, ['encrypt', 'decrypt'])

/** הצפנה בלי ריפוד: הדפדפן מוסיף תמיד בלוק ריפוד בסוף, ו־Word לא כותב אותו. האורך – כפולה של 16
 * @param {CryptoKey} key @param {Uint8Array<ArrayBuffer>} iv @param {Uint8Array<ArrayBuffer>} bytes */
export async function encrypt(key, iv, bytes) {
  const out = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-CBC', iv }, key, bytes))
  return out.subarray(0, bytes.length)
}

/** פענוח בלי ריפוד. הדפדפן דורש בלוק ריפוד תקין בסוף, ולכן הוא מוצפן כאן כהמשך של הבלוק האחרון
 * @param {CryptoKey} key @param {Uint8Array<ArrayBuffer>} iv @param {Uint8Array<ArrayBuffer>} bytes */
export async function decrypt(key, iv, bytes) {
  if (bytes.length % 16) throw new SealError('מבנה הקובץ המוצפן אינו תקין.')
  if (!bytes.length) return new Uint8Array(0)
  const end = await crypto.subtle.encrypt({ name: 'AES-CBC', iv: bytes.slice(-16) }, key, new Uint8Array(0))
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-CBC', iv }, key, join(bytes, new Uint8Array(end))))
}

/** פענוח שבו כל בלוק עומד לעצמו (ECB), שאין בדפדפן: הפענוח המשורשר מוסיף לכל בלוק את המוצפן שלפניו, וכאן הוא יורד
 * @param {CryptoKey} key @param {Uint8Array<ArrayBuffer>} bytes */
export async function decryptBlocks(key, bytes) {
  const out = await decrypt(key, new Uint8Array(16), bytes)
  for (let i = 16; i < out.length; i++) out[i] ^= bytes[i - 16]
  return out
}

/** @param {string} name @param {Uint8Array<ArrayBuffer>} key @param {Uint8Array<ArrayBuffer>} bytes */
export async function sign(name, key, bytes) {
  const signer = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: name }, false, ['sign'])
  return new Uint8Array(await crypto.subtle.sign('HMAC', signer, bytes))
}

// לכל דבר שמוצפן במפתח של הסיסמה יש קוד קבוע משלו
export const FOR = {
  verifier: [0xfe, 0xa7, 0xd2, 0x76, 0x3b, 0x4b, 0x9e, 0x79],
  verifierHash: [0xd7, 0xaa, 0x0f, 0x6d, 0x30, 0x61, 0x34, 0x4e],
  key: [0x14, 0x6e, 0x0b, 0xe7, 0xab, 0xac, 0xd0, 0xd6],
  signKey: [0x5f, 0xb2, 0xad, 0x01, 0x0c, 0xb9, 0xe1, 0xf6],
  signature: [0xa0, 0x67, 0x7f, 0x02, 0xb2, 0x2c, 0x84, 0x33]
}
export const SEGMENT = 4096 // כל קטע באורך הזה מוצפן בפני עצמו
export const PASSWORD_KEY = 'http://schemas.microsoft.com/office/2006/keyEncryptor/password'
