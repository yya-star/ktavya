// כותרות של מסמך Word שהומר לחיבור: תיבת טקסט, טבלה של ארבעה תאים, ומה שלא נכנס ונאמר (io/docx/headzones.js)
const { zipSync, strToU8 } = await import('fflate')
const { readDocx } = await import('ky/src/io/docx/read.js')
const { metaFromDocx } = await import('ky/src/io/fileops/open.js')
const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"',
  R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
  MC = 'xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"'
const P = (t, jc) =>
  `<w:p><w:pPr><w:bidi/>${jc ? `<w:jc w:val="${jc}"/>` : ''}</w:pPr><w:r>${t.startsWith('<') ? t : `<w:t>${t}</w:t>`}</w:r></w:p>`
const PAGE = '<w:fldChar w:fldCharType="begin"/><w:instrText> PAGE </w:instrText><w:fldChar w:fldCharType="end"/>'
const text = body => `<w:txbxContent>${body}</w:txbxContent>`
// כמו ש־Word כותב: הציור החדש, ועותק לגרסאות ישנות
const box = body =>
  `<mc:AlternateContent><mc:Choice Requires="wps"><w:drawing><wps:txbx xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape">${text(body)}</wps:txbx></w:drawing></mc:Choice>` +
  `<mc:Fallback><w:pict><v:textbox xmlns:v="urn:schemas-microsoft-com:vml">${text(body)}</v:textbox></w:pict></mc:Fallback></mc:AlternateContent>`
const old = body => `<w:pict><v:textbox xmlns:v="urn:schemas-microsoft-com:vml">${text(body)}</v:textbox></w:pict>`
const table = (rtl, ...cells) =>
  `<w:tbl><w:tblPr>${rtl ? '<w:bidiVisual/>' : ''}</w:tblPr><w:tr>${cells
    .map(
      c =>
        `<w:tc>${[c]
          .flat()
          .map(t => P(t))
          .join('')}</w:tc>`
    )
    .join('')}</w:tr></w:tbl>`
const convert = async head => {
  const files = {
    'word/document.xml': `<w:document ${W} xmlns:r="${R}"><w:body>${P('גוף')}<w:sectPr><w:headerReference w:type="default" r:id="rId1"/></w:sectPr></w:body></w:document>`,
    'word/_rels/document.xml.rels': `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/header" Target="header1.xml"/></Relationships>`,
    'word/header1.xml': `<w:hdr ${W} ${MC}>${head}</w:hdr>`
  }
  const zip = zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)])))
  const got = await readDocx(zip.buffer)
  return [metaFromDocx('בדיקה', got, true).layout.page.hfZones.top.odd, got.warnings]
}
const o = {}
// התיבה נכנסת באזור ריק של אותה שורה, ואם אין כזה – בשורה נוספת
o.boxBeside = await convert(P('ענן').replace('</w:p>', `<w:r>${box(P(PAGE, 'center'))}</w:r></w:p>`))
o.boxBelow = await convert(P('ענן').replace('</w:p>', `<w:r>${box(P('קשת') + P('נחל', 'end'))}</w:r></w:p>`))
o.boxOnly = await convert(P(old(P('סלע', 'center'))))
o.boxInCell = await convert(table(true, 'ענן', old(P('קשת')), 'נחל'))
// טבלה: עד שלושה תאים כמו קודם, ויותר – האמצעיים במרכז
o.three = await convert(table(true, 'ענן', 'קשת', 'נחל'))
o.four = await convert(table(true, 'ענן', 'קשת', 'נחל', 'סלע'))
o.fourLtr = await convert(table(false, 'ענן', 'קשת', ['נחל', 'חול'], 'סלע'))
// שלוש שורות נכנסות בלי הודעה. הרביעית לא נכנסת, ונאמר
o.lines = await convert(['ענן', 'קשת', 'נחל'].map(t => P(t)).join(''))
o.tooMany = await convert(['ענן', 'קשת', 'נחל', 'סלע'].map(t => P(t)).join(''))
return o
