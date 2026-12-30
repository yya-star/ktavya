// @ts-check
// תווים שב־Word הם אלמנט משלהם בתוך הריצה ולא חלק מ־w:t: טאב, מקף אופציונלי ומקף קשיח.
// משותף לשני כותבי ה־DOCX (docxRuns.js ו־word/wordmode/write.js)
import { X } from './xmlesc.js'

/** @type {Record<string, string>} */
const ELEMENTS = { '\t': '<w:tab/>', '\u00ad': '<w:softHyphen/>', '\u2011': '<w:noBreakHyphen/>' }

/** ריצות לטקסט, ריצה לכל תו מיוחד ולכל קטע שביניהם
 * @param {string} text @param {(part: string) => string} props ‎w:rPr לקטע */
export function runsOf(text, props) {
  const parts = text.split(/([\t\u00ad\u2011])/)
  let xml = ''
  for (let i = 0; i < parts.length; i += 2) {
    const part = parts[i]
    if (i) xml += `<w:r>${props(part)}${ELEMENTS[parts[i - 1]]}</w:r>`
    if (part) xml += `<w:r>${props(part)}<w:t xml:space="preserve">${X(part)}</w:t></w:r>`
  }
  return xml
}
