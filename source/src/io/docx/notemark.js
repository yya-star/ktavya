// @ts-check
// סימן משלה להערה ב־Word (w:customMarkFollows): הסימן כתוב באותה ריצה, אחרי הציון, ושוב בתחילת ההערה
import { X } from '../export/xmlesc.js'

const WORD = /wordprocessingml/
const LONGEST = 10
/** @param {Element | null | undefined} el @param {...string} names */
const is = (el, ...names) => !!el && WORD.test(el.namespaceURI || '') && names.includes(el.localName)
/** @param {Element} el @param {string} name */
const attr = (el, name) => el.getAttributeNS(el.namespaceURI, name) || ''

/** הטקסט של w:t או של w:sym. בגופני סמלים התו כתוב מעל F000, והצורה שלו ידועה רק לפי הגופן @param {Element} el */
const shown = el => {
  if (!is(el, 'sym')) return el.textContent || ''
  const code = parseInt(attr(el, 'char'), 16) || 0
  return String.fromCodePoint(
    code > 0xf020 && code < 0xf07f ? code - 0xf000 : code >= 0xe000 && code < 0xf900 ? 42 : code
  )
}

/** הסימן שכתוב אחרי הציון, והאלמנטים שלו; run – הריצה, כשאין בה דבר נוסף. null – הערה ממוספרת
 * @param {Element} reference @returns {{ mark: string, parts: Element[], run: Element | null } | null} */
export function ownMark(reference) {
  if (!['1', 'true', 'on'].includes(attr(reference, 'customMarkFollows'))) return null
  const parts = []
  for (let n = reference.nextElementSibling; n; n = n.nextElementSibling) if (is(n, 't', 'sym')) parts.push(n)
  const mark = parts.map(shown).join('').trim()
  // טקסט ארוך אחרי הציון אינו סימן. הוא נשאר טקסט, כדי שהכותב יראה אותו
  if (!mark || mark.length > LONGEST) return null
  const run = reference.parentElement,
    alone = [...(run?.children || [])].every(el => el === reference || is(el, 'rPr') || parts.includes(el))
  return { mark, parts, run: alone ? run : null }
}

/** התחלת ההערה: הסימן שכתוב בה נעשה מספר רגיל, כדי שאפשר יהיה להחליף אותו. מחזיר את מה שהיה שם, או null
 * @param {Element} paragraph @param {string} mark @param {string} kind footnote | endnote */
export function takeMark(paragraph, mark, kind) {
  const first = [...paragraph.getElementsByTagNameNS(paragraph.namespaceURI, '*')].find(
    el => is(el, 't', 'sym', `${kind}Ref`) && !(is(el, 't') && !el.textContent)
  )
  if (!first || is(first, `${kind}Ref`) || !shown(first).startsWith(mark)) return null
  const was = /** @type {Element} */ (first.cloneNode(true)),
    number = paragraph.ownerDocument.createElementNS(paragraph.namespaceURI, `w:${kind}Ref`)
  first.before(number)
  if (is(first, 'sym') || first.textContent === mark) first.remove()
  else {
    first.textContent = (first.textContent || '').slice(mark.length)
    first.setAttributeNS('http://www.w3.org/XML/1998/namespace', 'xml:space', 'preserve')
    was.textContent = mark
  }
  return was
}

/** הסימן כמו שהוא נכתב @param {string} mark */
export const markXml = mark => `<w:t xml:space="preserve">${X(mark)}</w:t>`
/** הציון שבטקסט: מספר, או סימן משלה @param {string} kind @param {number} id @param {string | null} mark */
export const referenceXml = (kind, id, mark) =>
  `<w:${kind}Reference${mark ? ' w:customMarkFollows="1"' : ''} w:id="${id}"/>${mark ? markXml(mark) : ''}`
