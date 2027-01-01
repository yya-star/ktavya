// @ts-check
// קטע של XML כטקסט, עם הסגירה הנכונה שלו. שינוי עיצוב במעקב (sectPrChange, pPrChange, rPrChange) מחזיק בתוכו אלמנט באותו שם,
// ולכן הסגירה הראשונה אינה בהכרח של החיצוני.

/** האלמנט הראשון בשם הזה, החל מ־from @param {string} xml @param {string} name למשל 'w:sectPr' @returns {{ start: number, end: number } | null} */
export function elementAt(xml, name, from = 0) {
  const tags = new RegExp(`<(/?)${name}(?=[\\s/>])[^>]*?(/?)>`, 'g')
  tags.lastIndex = from
  let start = -1,
    depth = 0
  for (let m = tags.exec(xml); m; m = tags.exec(xml)) {
    if (start < 0) {
      if (m[1]) continue
      start = m.index
    }
    if (m[1]) depth--
    else if (!m[2]) depth++
    if (!depth) return { start, end: tags.lastIndex }
  }
  return null
}
/** @param {string} xml @param {string} name */
export function elementText(xml, name) {
  const at = elementAt(xml, name)
  return at ? xml.slice(at.start, at.end) : ''
}
/** @param {string} xml @param {string} name */
export function withoutElement(xml, name) {
  const at = elementAt(xml, name)
  return at ? xml.slice(0, at.start) + xml.slice(at.end) : xml
}
