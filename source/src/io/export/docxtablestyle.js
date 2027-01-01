// @ts-check
// סגנונות הטבלה של רושם כסגנונות מלאים של Word: כותרת, סיכום, פסים ועמודות קצה. במסמך Word פתוח הטבלה מפנה לסגנון,
// והתאים נשארים נקיים: כך אפשר להחליף סגנון גם ב־Word, והטקסט לא מקבל עיצוב שאינו שלו.
import { LOOKS } from '../../doc/tablelooks.js'
import { lineXml, LOOK_STYLE } from './docxtablelook.js'

const hex = color => color.slice(1).toUpperCase()
const letters = ({ ink, bold }) =>
  ink || bold ? `<w:rPr>${bold ? '<w:b/><w:bCs/>' : ''}${ink ? `<w:color w:val="${hex(ink)}"/>` : ''}</w:rPr>` : ''
/** חלק אחד של הסגנון. lines – הקווים ששונים בו מהטבלה; בלי fill נכתב "בלי רקע", כדי שהפסים לא ייכנסו אליו */
const part = (type, face, lines = '') =>
  `<w:tblStylePr w:type="${type}">${letters(face)}<w:tcPr>` +
  (lines && `<w:tcBorders>${lines}</w:tcBorders>`) +
  (face.keep ? '' : `<w:shd w:val="clear" w:color="auto" w:fill="${face.fill ? hex(face.fill) : 'auto'}"/>`) +
  '</w:tcPr></w:tblStylePr>'

/** הריווח של הפסקאות בטבלה, כמו בסגנונות של Word עצמו: בלי רווח אחרי פסקה, ושורה בודדת. נכתב גם ב־styleXml */
export const STYLE_GAPS = { after: 0, line: 1 }

/** @param {import('../../doc/tablelooks.js').Look} look */
function styleXml({ id, name, band, header, total, lines }) {
  const sides = lines.sides ?? lines.outer
  const borders = [
    ['top', lines.outer],
    ['left', sides],
    ['bottom', lines.outer],
    ['right', sides],
    ['insideH', lines.h],
    ['insideV', lines.v]
  ]
  return (
    `<w:style w:type="table" w:customStyle="1" w:styleId="${LOOK_STYLE + id}"><w:name w:val="רושם – ${name}"/>` +
    '<w:uiPriority w:val="99"/><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr><w:tblPr><w:tblStyleRowBandSize w:val="1"/><w:tblStyleColBandSize w:val="1"/>' +
    `<w:tblBorders>${borders.map(([side, line]) => lineXml(side, line)).join('')}</w:tblBorders>` +
    '<w:tblCellMar><w:left w:w="108" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr>' +
    part('firstRow', header, lines.under && lineXml('bottom', lines.under)) +
    part('lastRow', total, lines.over && lineXml('top', lines.over)) +
    part('firstCol', { bold: true, keep: true }) +
    part('lastCol', { bold: true, keep: true }) +
    part('band1Vert', { fill: band }) +
    part('band1Horz', { fill: band }) +
    '</w:style>'
  )
}

/** קובץ הסגנונות עם הסגנונות שטבלאות המסמך מפנות אליהם. סגנון שכבר מוגדר במלואו נשאר כמו שהוא
 * @param {string} xml @param {Set<string> | null} ids */
export function putTableStyles(xml, ids) {
  for (const look of LOOKS.filter(({ id }) => ids?.has(id))) {
    const old = new RegExp(`<w:style\\b[^>]*w:styleId="${LOOK_STYLE + look.id}"[^>]*>[\\s\\S]*?</w:style>`).exec(
      xml
    )?.[0]
    if (!old) xml = xml.replace('</w:styles>', () => styleXml(look) + '</w:styles>')
    else if (!old.includes('<w:tblStylePr')) xml = xml.replace(old, () => styleXml(look))
  }
  return xml
}
