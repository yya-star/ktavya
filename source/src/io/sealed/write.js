// @ts-check
// הצפנה של קובץ Word בסיסמה, בהגדרות ש־Word עצמו כותב: AES-256, SHA-512 ו־100,000 סיבובים ([MS-OFFCRYPTO], Agile).
// בזיכרון נשמר הגיבוב של הסיסמה ולא הסיסמה. בכל שמירה מוגרל לקובץ מפתח חדש.
import { writeCompound } from '../doc/cfbwrite.js'
import {
  FOR,
  PASSWORD_KEY,
  SEGMENT,
  aesKey,
  encrypt,
  fit,
  hash,
  join,
  le32,
  random,
  sign,
  spin,
  utf16
} from './keys.js'

const HASH = 'SHA-512'
const ROUNDS = 100000
const MAIN = 'http://schemas.microsoft.com/office/2006/encryption'

/** @typedef {{ word: true, base: Uint8Array<ArrayBuffer>, salt: Uint8Array<ArrayBuffer> }} WordLock */

/** @param {string} password @returns {Promise<WordLock>} */
export async function makeWordLock(password) {
  const salt = random(16)
  return { word: true, base: await spin(HASH, salt, password, ROUNDS), salt }
}

const toB64 = bytes => btoa(String.fromCharCode(...bytes))
/** השלמה באפסים לכפולה של 16 @param {Uint8Array} bytes */
const full = bytes => join(bytes, new Uint8Array(-bytes.length & 15))

// ---------- הזרמים הקבועים, שאומרים ל־Word באיזה כלי התוכן מוצפן ----------
/** אורך, טקסט, והשלמה לכפולה של 4 @param {string} text */
const named = text => {
  const bytes = utf16(text)
  return join(le32(bytes.length), bytes, new Uint8Array(-bytes.length & 3))
}
const VERSIONS = join(le32(1), le32(1), le32(1)) // קורא, מעדכן וכותב: 1.0
function description() {
  const SPACE = 'StrongEncryptionDataSpace',
    TRANSFORM = 'StrongEncryptionTransform'
  const uses = join(le32(1), le32(0), named('EncryptedPackage'), named(SPACE)),
    id = join(le32(1), named('{FF9A3F03-56EF-4613-BDD5-5A41C1D07246}'))
  return {
    Version: join(named('Microsoft.Container.DataSpaces'), VERSIONS),
    DataSpaceMap: join(le32(8), le32(1), le32(uses.length + 4), uses),
    DataSpaceInfo: { [SPACE]: join(le32(8), le32(1), named(TRANSFORM)) },
    TransformInfo: {
      [TRANSFORM]: {
        '\x06Primary': join(
          le32(id.length + 4),
          id,
          named('Microsoft.Container.EncryptionTransform'),
          VERSIONS,
          le32(0),
          le32(0),
          le32(0),
          le32(4)
        )
      }
    }
  }
}

/** @param {Uint8Array<ArrayBuffer>} bytes @param {WordLock} lock @returns {Promise<Uint8Array<ArrayBuffer>>} */
export async function sealDocx(bytes, lock) {
  const secret = random(32),
    key = await aesKey(secret),
    salt = random(16)
  const startOf = async code => fit(await hash(HASH, join(salt, code)), 16)
  const parts = await Promise.all(
    Array.from({ length: Math.ceil(bytes.length / SEGMENT) }, async (_, i) =>
      encrypt(key, await startOf(le32(i)), full(bytes.subarray(i * SEGMENT, (i + 1) * SEGMENT)))
    )
  )
  const data = join(le32(bytes.length), le32(0), ...parts)

  const signKey = random(64),
    signature = await sign(HASH, signKey, data)
  const inMain = async (code, value) => toB64(await encrypt(key, await startOf(code), value))
  const inLock = async (code, value) => {
    const own = await aesKey(fit(await hash(HASH, join(lock.base, code)), 32))
    return toB64(await encrypt(own, lock.salt, value))
  }
  const verifier = random(16)
  const common = value =>
    `saltSize="16" blockSize="16" keyBits="256" hashSize="64" cipherAlgorithm="AES" cipherChaining="ChainingModeCBC" hashAlgorithm="SHA512" saltValue="${toB64(value)}"`
  const xml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n` +
    `<encryption xmlns="${MAIN}" xmlns:p="${PASSWORD_KEY}">` +
    `<keyData ${common(salt)}/>` +
    `<dataIntegrity encryptedHmacKey="${await inMain(FOR.signKey, signKey)}" encryptedHmacValue="${await inMain(FOR.signature, signature)}"/>` +
    `<keyEncryptors><keyEncryptor uri="${PASSWORD_KEY}">` +
    `<p:encryptedKey spinCount="${ROUNDS}" ${common(lock.salt)}` +
    ` encryptedVerifierHashInput="${await inLock(FOR.verifier, verifier)}"` +
    ` encryptedVerifierHashValue="${await inLock(FOR.verifierHash, await hash(HASH, verifier))}"` +
    ` encryptedKeyValue="${await inLock(FOR.key, secret)}"/>` +
    `</keyEncryptor></keyEncryptors></encryption>`
  return writeCompound({
    '\x06DataSpaces': description(),
    EncryptionInfo: join([4, 0, 4, 0], le32(0x40), new TextEncoder().encode(xml)),
    EncryptedPackage: data
  })
}
