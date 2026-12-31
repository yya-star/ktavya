// שוליים בייבוא מ־Word: גרסאות ישנות של רושם כתבו את הצד הפנימי מימין גם בשוליים מראה.
// בשתי הצורות השוליים של החיבור לא מתחלפים, ומקטע עם שוליים משלו נשמר
const { sectionReader } = await import('ky/src/io/docx/sections.js')
const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
const sect = (right, left) =>
  `<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="${right}" w:bottom="1134" w:left="${left}"/></w:sectPr>`
const saved = { w: 210, h: 297, top: 20, bottom: 20, inner: 22, outer: 18 }
const first = (sections, opts) => {
  const xml = new DOMParser().parseFromString(
    `<w:document xmlns:w="${W}"><w:body>${sections.join('')}</w:body></w:document>`,
    'text/xml'
  )
  const a = sectionReader(xml.documentElement, {}, opts).firstBreak()?.attrs
  return a ? { inner: a.inner, outer: a.outer } : null
}
const mirror = { saved, mirror: true }
return {
  old: first([sect(1247, 1020)], mirror),
  now: first([sect(1020, 1247)], mirror),
  plain: first([sect(1247, 1020)], { saved, mirror: false }),
  foreign: first([sect(1440, 1800)], {}),
  own: first([sect(1701, 1247), sect(1020, 1247)], mirror),
  ownOld: first([sect(1247, 1701), sect(1247, 1020)], mirror)
}
