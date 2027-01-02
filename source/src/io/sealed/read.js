// @ts-check
// פתיחה של קובץ Word מוצפן: ההצפנה של Word 2010 והלאה (Agile) ושל Word 2007 (Standard), לפי [MS-OFFCRYPTO]
import { compoundFile } from '../doc/cfb.js'
import {
  FOR,
  PASSWORD_KEY,
  SEGMENT,
  SealError,
  aesKey,
  decrypt,
  decryptBlocks,
  fit,
  hash,
  join,
  le32,
  same,
  sign,
  spin
} from './keys.js'

const UNKNOWN = 'הקובץ מוצפן בדרך שרושם לא מכיר. אם הוא נפתח ב־Word, שמרו אותו שם עם סיסמה מחדש או בלי סיסמה.'
const DAMAGED = 'הקובץ המוצפן פגום.'
const MOST_ROUNDS = 10000000 // הגבול שבתקן

/** @typedef {{ info: Uint8Array<ArrayBuffer>, data: Uint8Array<ArrayBuffer> }} Sealed */

/** האם זה קובץ Office מוצפן. ‎null – לא @param {Uint8Array} bytes @returns {Sealed | null} */
export function sealedFile(bytes) {
  if (bytes.length < 8 || bytes[0] !== 0xd0 || bytes[1] !== 0xcf || bytes[2] !== 0x11 || bytes[3] !== 0xe0) return null
  try {
    const stream = compoundFile(bytes),
      data = stream('EncryptedPackage')
    return data && { info: new Uint8Array(stream('EncryptionInfo') || []), data: new Uint8Array(data) }
  } catch {
    return null
  }
}

const fromB64 = text => Uint8Array.from(atob(text), c => c.charCodeAt(0))
const number = (el, name) => Number(el.getAttribute(name))

/** הגדרות ההצפנה של חלק אחד @param {Element | undefined} el */
function settings(el) {
  if (!el) throw new SealError(UNKNOWN)
  const name = /^SHA-?(1|256|384|512)$/.exec(el.getAttribute('hashAlgorithm') || '')
  const known =
    name &&
    el.getAttribute('cipherAlgorithm') === 'AES' &&
    el.getAttribute('cipherChaining') === 'ChainingModeCBC' &&
    number(el, 'blockSize') === 16 &&
    [128, 256].includes(number(el, 'keyBits'))
  if (!known) throw new SealError(UNKNOWN)
  const bytes = attribute => {
    try {
      return fromB64(el.getAttribute(attribute) || '')
    } catch {
      throw new SealError(DAMAGED)
    }
  }
  return {
    hash: 'SHA-' + name[1],
    hashSize: number(el, 'hashSize'),
    keySize: number(el, 'keyBits') / 8,
    salt: bytes('saltValue'),
    bytes
  }
}

/** @param {Sealed} sealed @param {string} password */
async function openAgile({ info, data }, password) {
  const xml = new DOMParser().parseFromString(new TextDecoder().decode(info.subarray(8)), 'application/xml'),
    first = name => xml.getElementsByTagNameNS('*', name)[0]
  const encryptor = [...xml.getElementsByTagNameNS('*', 'keyEncryptor')].find(
      k => k.getAttribute('uri') === PASSWORD_KEY
    ),
    lock = settings(encryptor?.getElementsByTagNameNS('*', 'encryptedKey')[0]),
    main = settings(first('keyData')),
    rounds = number(encryptor?.firstElementChild, 'spinCount')
  if (!(rounds >= 0 && rounds <= MOST_ROUNDS)) throw new SealError(UNKNOWN)

  const base = await spin(lock.hash, lock.salt, password, rounds)
  const unlock = async (code, attribute) => {
    const key = await aesKey(fit(await hash(lock.hash, join(base, code)), lock.keySize))
    return decrypt(key, fit(lock.salt, 16), lock.bytes(attribute))
  }
  const verifier = await unlock(FOR.verifier, 'encryptedVerifierHashInput'),
    expected = await unlock(FOR.verifierHash, 'encryptedVerifierHashValue'),
    found = await hash(lock.hash, verifier.slice(0, lock.salt.length))
  if (!same(found, expected.subarray(0, found.length))) return null

  const key = await aesKey((await unlock(FOR.key, 'encryptedKeyValue')).slice(0, main.keySize))
  const startOf = async code => fit(await hash(main.hash, join(main.salt, code)), 16)
  const integrity = first('dataIntegrity')
  if (integrity) {
    const read = async (code, name) =>
      (await decrypt(key, await startOf(code), fromB64(integrity.getAttribute(name) || ''))).slice(0, main.hashSize)
    const signature = await sign(main.hash, await read(FOR.signKey, 'encryptedHmacKey'), data)
    if (!same(signature, await read(FOR.signature, 'encryptedHmacValue'))) throw new SealError(DAMAGED)
  }
  const count = Math.ceil((data.length - 8) / SEGMENT),
    parts = await Promise.all(
      Array.from({ length: count }, async (_, i) => {
        const from = 8 + i * SEGMENT
        return decrypt(key, await startOf(le32(i)), data.slice(from, from + SEGMENT))
      })
    )
  return join(...parts)
}

/** @param {Sealed} sealed @param {string} password */
async function openStandard({ info, data }, password) {
  const view = new DataView(info.buffer),
    headSize = view.getUint32(8, true),
    algorithm = view.getUint32(20, true),
    keySize = { 0x660e: 16, 0x6610: 32 }[algorithm]
  if (!keySize) throw new SealError(UNKNOWN)
  const at = 12 + headSize + 4,
    salt = info.slice(at, at + 16),
    verifier = info.slice(at + 16, at + 32),
    expected = info.slice(at + 36, at + 68)
  const base = await hash('SHA-1', join(await spin('SHA-1', salt, password, 50000), le32(0)))
  const half = async fill => {
    const block = new Uint8Array(64).fill(fill)
    base.forEach((x, i) => (block[i] ^= x))
    return hash('SHA-1', block)
  }
  const key = await aesKey(join(await half(0x36), await half(0x5c)).slice(0, keySize)),
    found = await hash('SHA-1', await decryptBlocks(key, verifier))
  if (!same(found, (await decryptBlocks(key, expected)).subarray(0, 20))) return null
  return decryptBlocks(key, data.slice(8, 8 + Math.floor((data.length - 8) / 16) * 16))
}

/** @param {Sealed} sealed @param {string} password @returns {Promise<Uint8Array<ArrayBuffer> | null>} ‎null – הסיסמה שגויה */
export async function openSealed(sealed, password) {
  const { info, data } = sealed
  if (info.length < 8 || data.length < 8) throw new SealError(info.length ? DAMAGED : UNKNOWN)
  const view = new DataView(info.buffer),
    major = view.getUint16(0, true),
    minor = view.getUint16(2, true)
  let plain
  if (major === 4 && minor === 4) plain = await openAgile(sealed, password)
  else if (minor === 2 && major >= 2 && major <= 4 && info.length >= 84) plain = await openStandard(sealed, password)
  else throw new SealError(UNKNOWN)
  if (!plain) return null
  const size = new DataView(data.buffer).getUint32(0, true)
  if (size > plain.length) throw new SealError(DAMAGED)
  return plain.slice(0, size)
}
