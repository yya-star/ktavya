// @ts-check
import { readText } from './slices.js'

/** @param {ArrayBuffer|Uint8Array} bytes @returns {Promise<string|null>} */
export async function sha256(bytes) {
  if (!globalThis.crypto?.subtle) return null
  try {
    const input = bytes instanceof Uint8Array ? new Uint8Array(bytes) : bytes
    const digest = await crypto.subtle.digest('SHA-256', input)
    return Array.from(new Uint8Array(digest), x => x.toString(16).padStart(2, '0')).join('')
  } catch (error) {
    console.warn('SHA-256 unavailable', error)
    return null
  }
}

/** @typedef {{hash:string|null, text?:string, size:number,lastModified:number}} FileSnapshot */
/** @param {{getFile:()=>Promise<File>,disk?:boolean}} target @param {boolean} word @returns {Promise<FileSnapshot>} */
export async function inspectFile(target, word) {
  const file = await target.getFile()
  const { size, lastModified } = file
  const hash = word || target.disk ? await sha256(await file.arrayBuffer()) : null
  const text = word ? undefined : await readText(file)
  return { hash, text, size, lastModified }
}

/** @param {FileSnapshot} a @param {FileSnapshot} b @param {boolean} word */
export function unchanged(a, b, word) {
  return word
    ? !!a.hash && a.hash === b.hash && a.lastModified === b.lastModified && a.size === b.size
    : a.text === b.text && a.hash === b.hash
}

/** @param {Uint8Array} a @param {Uint8Array|ArrayBuffer} b */
export function sameBytes(a, b) {
  const other = b instanceof Uint8Array ? b : new Uint8Array(b)
  if (a.length !== other.length) return false
  for (let i = 0; i < a.length; i++) if (a[i] !== other[i]) return false
  return true
}
