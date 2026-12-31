// @ts-check
// מצב Word מלא (prefs.wordFull): פסקה שנערכה ונכתבת מחדש מקבלת רמז חדש – סימנייה נסתרת שעוטפת אותה ורשומה בחלק
// הנסתר של הרמזים (doc/wordhints.js). פסקה שלא נערכה נשמרת כמו במקור, עם הסימנייה שכבר יש בה.
// רק בקובץ שכבר יש בו חלק רמזים (קובץ של רושם); במסמך Word אחר לא מוסיפים חלקים.
import { strToU8 } from 'fflate'
import { HINTS_NS, HINT_MARK, hintAttrs } from '../../doc/wordhints.js'
import { X } from '../../io/export/xmlesc.js'

/** @param {Record<string, Uint8Array>} files */
export function wordHints(files) {
  const dec = new TextDecoder()
  const name = Object.keys(files).find(
    n => /^customXml\/item\d+\.xml$/i.test(n) && dec.decode(files[n]).includes(HINTS_NS)
  )
  if (!name) return null
  const root = new DOMParser().parseFromString(dec.decode(files[name]), 'application/xml').documentElement
  /** @type {Record<string, any>} */
  let data = {}
  try {
    data = JSON.parse(root.textContent || '{}')
  } catch {
    return null
  }
  let next = Math.max(0, ...Object.keys(data).map(Number).filter(Number.isFinite)) + 1,
    bm = 790000,
    added = 0
  return {
    /** הפסקה שנכתבה מחדש, עם רמז אם יש לה עיצוב ש־Word לא מכיר
     * @param {import('prosemirror-model').Node} n @param {string} xml */
    wrap(n, xml) {
      const a = hintAttrs(n.attrs)
      if (!a || !xml.endsWith('</w:p>')) return xml
      const key = String(next++),
        id = bm++
      data[key] = { a }
      added++
      const at = xml.indexOf('</w:pPr>') >= 0 ? xml.indexOf('</w:pPr>') + 8 : xml.indexOf('>') + 1
      return (
        xml.slice(0, at) +
        `<w:bookmarkStart w:id="${id}" w:name="${HINT_MARK}${key}"/>` +
        xml.slice(at, -6) +
        `<w:bookmarkEnd w:id="${id}"/></w:p>`
      )
    },
    finish() {
      if (!added) return
      files[name] = strToU8(
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><hints xmlns="${HINTS_NS}" version="1">${X(JSON.stringify(data))}</hints>`
      )
    }
  }
}
