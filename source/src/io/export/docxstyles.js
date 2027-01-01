// @ts-check
// styles.xml – ברירות מחדל, כותרות 1–4, סגנון לכל מערכת ביאורים ("רושם – <שם>"), הערות, תוכן ומפתח.
import { X } from './xmlesc.js'
import { textStylesXml } from './docxtextstyles.js'
import { lookRunProps, styleSpacing } from './docxlook.js'
import { defaultStyles } from '../../doc/model.js'

// NS – מרחבי השמות של המסמך; mf – מיפוי גופנים; modeOf / sysKey – מ־docx.js; tables – סגנונות הטבלאות שבמסמך
export function wordStyles(meta, { NS, mf, modeOf, sysKey, tables = '', toc = '' }) {
  const P = meta.styles.para
  // בחיבור שהומר ממסמך Word סגנון הגוף הוא של המסמך
  const body0 = P.body || P[meta.settings.defaultStyle] || defaultStyles().para.body
  const H = meta.styles.heading
  // כותרת שמתחילה עמוד (doc/pagerules.js) – w:pageBreakBefore בסגנון. אי־זוגי/זוגי אין בסגנון של Word – עמוד חדש בלבד (docxwarn)
  const cs = meta.layout.chapterStart
  const startsPage = l =>
    H[l]?.startOn ? H[l].startOn !== 'none' : !!(cs && cs.mode && cs.mode !== 'none' && l <= (cs.level || 1))
  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles ${NS}>
<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="${X(mf(body0.font))}" w:hAnsi="${X(mf(body0.font))}" w:cs="${X(mf(body0.font))}"/><w:sz w:val="${body0.size * 2}"/><w:szCs w:val="${body0.size * 2}"/><w:rtl/><w:lang w:bidi="he-IL"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:bidi/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:pPr><w:widowControl/><w:bidi/><w:jc w:val="both"/></w:pPr></w:style>
${[1, 2, 3, 4].map(l => `<w:style w:type="paragraph" w:styleId="Heading${l}"><w:name w:val="heading ${l}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/>${startsPage(l) ? '<w:pageBreakBefore/>' : ''}${styleSpacing(H[l])}<w:jc w:val="${H[l].align === 'right' ? 'start' : 'center'}"/><w:outlineLvl w:val="${l - 1}"/></w:pPr><w:rPr><w:rFonts w:ascii="${X(mf(H[l].font))}" w:hAnsi="${X(mf(H[l].font))}" w:cs="${X(mf(H[l].font))}"/>${lookRunProps(H[l], true, `<w:sz w:val="${H[l].size * 2}"/><w:szCs w:val="${H[l].size * 2}"/>`)}</w:rPr></w:style>`).join('')}
${sysStyles()}${textStylesXml(meta, mf)}${tables}${toc}
<w:style w:type="paragraph" w:styleId="Caption"><w:name w:val="caption"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:before="60" w:after="200"/><w:jc w:val="center"/></w:pPr><w:rPr><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="FootnoteText"><w:name w:val="footnote text"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="0"/></w:pPr><w:rPr><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr></w:style>
<w:style w:type="character" w:styleId="FootnoteReference"><w:name w:val="footnote reference"/><w:rPr><w:vertAlign w:val="superscript"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="EndnoteText"><w:name w:val="endnote text"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="0"/></w:pPr><w:rPr><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr></w:style>
<w:style w:type="character" w:styleId="EndnoteReference"><w:name w:val="endnote reference"/><w:rPr><w:vertAlign w:val="superscript"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="TOCHeading"><w:name w:val="TOC Heading"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:before="240" w:after="120"/><w:jc w:val="center"/></w:pPr><w:rPr><w:b/><w:bCs/><w:sz w:val="28"/><w:szCs w:val="28"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="IndexHeading"><w:name w:val="index heading"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr><w:spacing w:before="240" w:after="120"/><w:jc w:val="center"/></w:pPr><w:rPr><w:b/><w:bCs/><w:sz w:val="28"/><w:szCs w:val="28"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="CommentText"><w:name w:val="annotation text"/><w:basedOn w:val="Normal"/><w:rPr><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr></w:style>
<w:style w:type="character" w:styleId="CommentReference"><w:name w:val="annotation reference"/><w:rPr><w:sz w:val="16"/><w:szCs w:val="16"/></w:rPr></w:style>
<w:style w:type="character" w:styleId="Hyperlink"><w:name w:val="Hyperlink"/><w:rPr><w:color w:val="7A4B12"/></w:rPr></w:style>
</w:styles>`
  function sysStyles() {
    // הגופן והגודל בסגנון ולא בכל ריצה (docxRuns.js), כדי ששינוי הסגנון ב־Word ישנה את כל ההערות מאותו סוג
    const N = P.note || body0,
      font = X(mf(N.font)),
      noteLook = `<w:rPr><w:rFonts w:ascii="${font}" w:hAnsi="${font}" w:cs="${font}"/><w:sz w:val="${Math.round(N.size * 2)}"/><w:szCs w:val="${Math.round(N.size * 2)}"/></w:rPr>`
    return meta.systems
      .filter(s => ['footnote', 'endnote'].includes(modeOf(s.id)))
      .map(s => {
        const en = modeOf(s.id) === 'endnote',
          k = sysKey(s.id),
          col = /^#[0-9a-f]{6}$/i.test(s.color || '') ? s.color.slice(1) : null
        const nm = X('רושם – ' + s.name)
        return (
          `<w:style w:type="paragraph" w:customStyle="1" w:styleId="KtavyaNote_${k}"><w:name w:val="${nm}"/><w:basedOn w:val="${en ? 'EndnoteText' : 'FootnoteText'}"/><w:qFormat/>${noteLook}</w:style>` +
          `<w:style w:type="character" w:customStyle="1" w:styleId="KtavyaRef_${k}"><w:name w:val="${nm} – ציון"/><w:basedOn w:val="${en ? 'EndnoteReference' : 'FootnoteReference'}"/><w:rPr>${col ? `<w:color w:val="${col}"/>` : ''}</w:rPr></w:style>`
        )
      })
      .join('')
  }
  return stylesXml
}
