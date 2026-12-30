// @ts-check
// הצפנת קובץ ‎.ktav בסיסמה: PBKDF2 (SHA-256) למפתח, ו־AES-GCM לתוכן – מה שהדפדפן נותן (WebCrypto), בלי ספריות.
// הקובץ המוצפן הוא JSON עם format משלו, כך שגרסה ישנה אומרת שאינה מכירה אותו ולא פותחת טקסט משובש.
// סיסמה שגויה או קובץ פגום נכשלים בפענוח (GCM מאמת את התוכן), ולא מחזירים תוכן חלקי.

export const LOCKED_FORMAT = 'ktav-yad-locked'
const ROUNDS = 600000
const MAX_ROUNDS = 5000000

/** @typedef {{ key: CryptoKey, salt: string, rounds: number }} Lock */

const toB64 = (/** @type {Uint8Array} */ bytes) => {
  let out = ''
  for (let i = 0; i < bytes.length; i += 0x8000) out += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(out)
}
const fromB64 = (/** @type {string} */ text) => Uint8Array.from(atob(text), c => c.charCodeAt(0))

/** האם הדפדפן יודע להצפין */
export const canLock = () => !!globalThis.crypto?.subtle

/** @param {string} password @param {string} [salt] @param {number} [rounds] @returns {Promise<Lock>} */
export async function makeLock(password, salt = toB64(crypto.getRandomValues(new Uint8Array(16))), rounds = ROUNDS) {
  const secret = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password.normalize('NFC')),
    'PBKDF2',
    false,
    ['deriveKey']
  )
  const key = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: fromB64(salt), iterations: rounds },
    secret,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  )
  return { key, salt, rounds }
}

/** @param {string} text @returns {any} המעטפת של קובץ מוצפן, או null */
export function lockedFile(text) {
  if (!text.slice(0, 200).includes(LOCKED_FORMAT)) return null
  try {
    const box = JSON.parse(text)
    return box?.format === LOCKED_FORMAT ? box : null
  } catch {
    return null
  }
}

/** @param {string} text @param {Lock} lock */
export async function lockText(text, lock) {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, lock.key, new TextEncoder().encode(text))
  return JSON.stringify(
    {
      format: LOCKED_FORMAT,
      version: 1,
      about: 'חיבור רושם מוגן בסיסמה. לפתיחה צריך גרסה של רושם שיש בה הגנה בסיסמה.',
      salt: lock.salt,
      rounds: lock.rounds,
      iv: toB64(iv),
      data: toB64(new Uint8Array(data))
    },
    null,
    1
  )
}

/** פענוח עם מפתח קיים; זורק כשהמפתח אינו של הקובץ @param {any} box @param {Lock} lock */
export async function openWithLock(box, lock) {
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(box.iv) }, lock.key, fromB64(box.data))
  return new TextDecoder().decode(plain)
}

/** @param {any} box @param {string} password @returns {Promise<{ text: string, lock: Lock } | null>} null – הסיסמה שגויה */
export async function openLocked(box, password) {
  const rounds = Number(box.rounds)
  if (box.version !== 1 || !(rounds > 0 && rounds <= MAX_ROUNDS)) throw new Error('סוג ההצפנה בקובץ אינו מוכר')
  const lock = await makeLock(password, box.salt, rounds)
  try {
    return { text: await openWithLock(box, lock), lock }
  } catch {
    return null
  }
}
