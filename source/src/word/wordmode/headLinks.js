// @ts-check
// קישורים ותמונות של כותרת במסמך Word: לכל כותרת קובץ קשרים משלה, והתמונות הן קבצים בחבילה
import { strToU8 } from 'fflate'

/** @param {string} path */
export const relsOf = path => path.replace(/([^/]+)$/, '_rels/$1.rels')
/** @param {string} xml */
const links = xml => [...xml.matchAll(/<Relationship\b[^>]*>/g)].map(String).join('')
/** @param {string} a @param {string} b */
export const sameLinks = (a, b) => links(a) === links(b)

/** @param {string} b64 */
export const fromBase64 = b64 => Uint8Array.from(atob(b64), c => c.charCodeAt(0))
/** @param {Uint8Array} bytes */
export function toBase64(bytes) {
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(bin)
}

/** הקבצים שהמסמך מפנה אליהם, לפי המזהה @param {string} rels @returns {Map<string, string>} */
export const targetsOf = rels =>
  new Map(
    [...rels.matchAll(/<Relationship\b[^>]*>/g)].map(([rel]) => {
      const to = (/\bTarget="([^"]*)"/.exec(rel)?.[1] || '').replace(/^\//, '')
      return [/\bId="([^"]*)"/.exec(rel)?.[1] || '', to.startsWith('word/') ? to : 'word/' + to.replace(/^\.\//, '')]
    })
  )

/** הקישורים והתמונות שנוספו לכותרת @param {string} path @param {string} rels @param {Record<string, string>} made
 * @param {Record<string, Uint8Array>} files @param {(name: string) => string | null} text */
export function addLinks(path, rels, made, files, text) {
  files[relsOf(path)] = strToU8(rels)
  for (const name of targetsOf(rels).values()) {
    if (files[name] || !made[name]) continue
    files[name] = fromBase64(made[name])
    const ext = name.split('.').pop() || '',
      types = text('[Content_Types].xml') || ''
    if (!new RegExp(`Extension="${ext}"`, 'i').test(types))
      files['[Content_Types].xml'] = strToU8(
        types.replace(/<Types\b[^>]*>/, open => `${open}<Default Extension="${ext}" ContentType="image/${ext}"/>`)
      )
  }
}
