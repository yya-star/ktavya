// @ts-check
// סגנונות הטקסט של החיבור כסגנונות תו של Word (w:type="character"), באותם שמות
import { X } from './xmlesc.js'
import { textStyles } from '../../doc/textstyles.js'

export const TEXT_STYLE = 'KtavyaText_'
export const textStyleId = id => TEXT_STYLE + id

// שמות ש־Word שומר לעצמו או שכבר נכתבו כסגנון פסקה: סגנון תו באותו שם היה מוחלף בסגנון הקיים
const TAKEN =
  /^(normal|heading \d|caption|(foot|end)note (text|reference)|annotation (text|reference)|hyperlink|toc \d)$/i

function wordName(name, used) {
  // פסיק ונקודה־פסיק מפרידים בין שמות חלופיים של אותו סגנון
  const base =
    name
      .replace(/[,;{}\\]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim() || 'סגנון טקסט'
  let out = TAKEN.test(base) ? base + ' (טקסט)' : base
  for (let n = 2; used.has(out.toLowerCase()); n++) out = base + ' ' + n
  used.add(out.toLowerCase())
  return out
}

/** @param {any} meta @param {(font: string) => string} mf מיפוי הגופנים */
export function textStylesXml(meta, mf) {
  const used = new Set()
  return textStyles(meta)
    .map(({ id, name, st }) => {
      const flag = (v, ...tags) => (v == null ? '' : tags.map(t => (v ? `<w:${t}/>` : `<w:${t} w:val="0"/>`)).join(''))
      const font = st.font && X(mf(st.font)),
        size = st.size && Math.round(st.size * 2),
        color = /^#[0-9a-f]{6}$/i.test(st.color || '') && String(st.color).slice(1)
      return (
        `<w:style w:type="character" w:customStyle="1" w:styleId="${textStyleId(X(id))}">` +
        `<w:name w:val="${X(wordName(name, used))}"/><w:uiPriority w:val="1"/><w:qFormat/><w:rPr>` +
        (font ? `<w:rFonts w:ascii="${font}" w:hAnsi="${font}" w:cs="${font}"/>` : '') +
        flag(st.bold, 'b', 'bCs') +
        flag(st.italic, 'i', 'iCs') +
        (color ? `<w:color w:val="${color}"/>` : '') +
        (size ? `<w:sz w:val="${size}"/><w:szCs w:val="${size}"/>` : '') +
        (st.underline == null ? '' : `<w:u w:val="${st.underline ? 'single' : 'none'}"/>`) +
        `</w:rPr></w:style>`
      )
    })
    .join('')
}
