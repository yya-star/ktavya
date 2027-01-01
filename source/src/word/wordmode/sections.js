// @ts-check
// מאפייני המקטעים (w:sectPr) של מסמך Word, כטקסט

// מה שבא אחרי הגבולות ומספרי השורות במאפייני המקטע
const AFTER =
  /<w:(?:pgNumType|cols|formProt|vAlign|noEndnote|titlePg|textDirection|bidi|rtlGutter|docGrid|printerSettings|sectPrChange)\b|<\/w:sectPr>/

/** עובר על כל המקטעים לפי הסדר. גרסה קודמת של מקטע (sectPrChange) היא בסוף המקטע ולא מקטע בעצמה
 * @param {string} xml @param {(section: string, index: number) => string} change */
export function eachSection(xml, change) {
  let index = 0
  return xml.replace(/<w:sectPr\b[^>]*?(?:\/>|>[\s\S]*?<\/w:sectPr>)/g, section => {
    const whole = section.endsWith('/>') ? section.slice(0, -2) + '></w:sectPr>' : section,
      cut = whole.search(/<w:sectPrChange\b/)
    return cut < 0
      ? change(whole, index++)
      : change(whole.slice(0, cut) + '</w:sectPr>', index++).slice(0, -11) + whole.slice(cut)
  })
}
/** מחליף את הגבולות או את מספרי השורות של מקטע; xml ריק – מסיר
 * @param {string} section @param {'pgBorders' | 'lnNumType'} name @param {string} xml */
export function setInSection(section, name, xml) {
  const plain = section.replace(new RegExp(`<w:${name}\\b[^>]*?(?:/>|>[\\s\\S]*?</w:${name}>)`), '')
  if (!xml) return plain
  // מספרי השורות אחרי הגבולות
  const at = name === 'pgBorders' ? plain.search(new RegExp('<w:lnNumType\\b|' + AFTER.source)) : plain.search(AFTER)
  return plain.slice(0, at) + xml + plain.slice(at)
}
/** איפה מתחיל המקטע האחרון שלפני המקום הזה, ולא הגרסה הקודמת שבתוכו. ‎-1 כשאין @param {string} xml @param {number} [before] */
export function lastSection(xml, before = xml.length) {
  const at = xml.lastIndexOf('<w:sectPr', before),
    change = at < 0 ? -1 : xml.lastIndexOf('<w:sectPrChange', at)
  return change < 0 || xml.lastIndexOf('</w:sectPrChange>', at) > change ? at : xml.lastIndexOf('<w:sectPr', change - 1)
}
