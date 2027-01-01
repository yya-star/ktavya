// @ts-check
// "עמודי Word": הגופנים ש־Word רשם בקובץ. טוענים אותם לפני העימוד הראשון, כדי שלא יתחיל מחדש כשהם מגיעים
import { zipParts } from '../../io/docx.js'

const PARTS = ['word/fontTable.xml', 'word/styles.xml', 'word/theme/theme1.xml']

/** @param {Uint8Array} docx @returns {Promise<string[]>} */
export async function fontsIn(docx) {
  const read = zipParts(docx.buffer),
    has = read.names(),
    names = new Set()
  for (const name of PARTS.filter(p => has.includes(p))) {
    const xml = new TextDecoder().decode(/** @type {Uint8Array} */ (await read(name, true)))
    const found = name.includes('theme')
      ? xml.matchAll(/<a:(?:latin|cs)\b[^>]*\btypeface="([^"]+)"|<a:font script="Hebr" typeface="([^"]+)"/g)
      : xml.matchAll(/<w:font\b[^>]*\bw:name="([^"]+)"|\bw:(?:ascii|hAnsi|cs)="([^"]+)"/g)
    for (const m of found) names.add((m[1] || m[2]).replaceAll('&amp;', '&'))
  }
  return [...names]
}
