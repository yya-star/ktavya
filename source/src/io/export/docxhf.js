// @ts-check
// כותרות עליונות ותחתונות ב־Word – header/footer 1 (אי־זוגי), 2 (זוגי), 3 (עמוד ראשון),
// כותרת רגילה או לפי doc/headers.js, מספר עמוד בשדה PAGE. {פרק} = STYLEREF 1 (רמת כותרת – עובד בכל שפת Word).
import { customHeaders, headerTemplate, headerParts, zonesOn, zonesFor, zoneParts } from '../../doc/headers.js'

export function wordHeadersFooters(meta, textRun0) {
  const pg = meta.layout.page
  // גופן וגודל הכותרות (hfFont, hfSize) – גם לשדות
  const hfSize = pg.hfSize > 0 ? pg.hfSize : 10
  const textRun = (t, marks, extra = {}) =>
    textRun0(t, marks, { ...extra, size: extra.size != null ? hfSize : undefined, font: pg.hfFont || extra.font })
  const headerText = pg.header
    ? pg.headerText && !['title', 'auto'].includes(pg.headerText)
      ? pg.headerText
      : meta.title
    : ''
  const hasNum = pg.pageNum && pg.pageNum !== 'none'
  const numTop = hasNum && pg.pageNum.startsWith('top'),
    numOuter = hasNum && pg.pageNum.includes('outer')
  const pageField =
    '<w:r><w:rPr><w:rtl/></w:rPr><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:rPr><w:rtl/></w:rPr><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r><w:rPr><w:rtl/></w:rPr><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:rPr><w:rtl/></w:rPr><w:t>1</w:t></w:r><w:r><w:rPr><w:rtl/></w:rPr><w:fldChar w:fldCharType="end"/></w:r>'
  const hfPart = (tag, inner) =>
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:${tag} xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">${inner}</w:${tag}>`
  const numPara = jc => `<w:p><w:pPr><w:bidi/><w:jc w:val="${jc}"/></w:pPr>${pageField}</w:p>`
  if (zonesOn(pg)) return zoneHeadersFooters(meta, pg, textRun, hfPart)
  const headParts = []
  const headerP = jcNum => {
    let inner = ''
    if (headerText)
      inner += `<w:p><w:pPr><w:bidi/><w:jc w:val="center"/>${pg.headerRule ? '<w:pBdr><w:bottom w:val="single" w:sz="4" w:space="1" w:color="817965"/></w:pBdr>' : ''}</w:pPr>${textRun(headerText, [], { size: 10 })}</w:p>`
    if (numTop) inner += numPara(jcNum)
    return inner || '<w:p/>'
  }
  const footerP = jcNum => (hasNum && !numTop ? numPara(jcNum) : '<w:p/>')
  // כותרת זוגי/אי־זוגי/עמוד ראשון (doc/headers.js): {פרק} = שדה STYLEREF של כותרת 1, {שם} = שם החיבור
  const custom = customHeaders(pg)
  const customHead = (odd, jcNum) => {
    const parts = headerParts(headerTemplate(pg, { odd, first: false }))
    const runs = parts
      .map(x =>
        x.kind === 'text'
          ? textRun(x.text, [], { size: 10 })
          : x.kind === 'title'
            ? textRun(meta.title || '', [], { size: 10 })
            : `<w:fldSimple w:instr=" STYLEREF 1 \\* MERGEFORMAT ">${textRun(' ', [], { size: 10 })}</w:fldSimple>`
      )
      .join('')
    let inner = `<w:p><w:pPr><w:bidi/><w:jc w:val="center"/>${pg.headerRule ? '<w:pBdr><w:bottom w:val="single" w:sz="4" w:space="1" w:color="817965"/></w:pBdr>' : ''}</w:pPr>${runs}</w:p>`
    if (numTop) inner += numPara(jcNum)
    return inner
  }
  const even = (numOuter && pg.mirror) || (custom && !!pg.hdrDiffOddEven)
  if (custom) {
    headParts.push(['header1.xml', 'header', hfPart('hdr', customHead(true, numOuter ? 'end' : 'center')), 'default'])
    if (even)
      headParts.push([
        'header2.xml',
        'header',
        hfPart('hdr', customHead(!pg.hdrDiffOddEven, numOuter && pg.mirror ? 'start' : numOuter ? 'end' : 'center')),
        'even'
      ])
  } else if (headerText || numTop) {
    headParts.push(['header1.xml', 'header', hfPart('hdr', headerP(numOuter ? 'end' : 'center')), 'default'])
    if (even) headParts.push(['header2.xml', 'header', hfPart('hdr', headerP('start')), 'even'])
  }
  if (hasNum && !numTop) {
    headParts.push(['footer1.xml', 'footer', hfPart('ftr', footerP(numOuter ? 'end' : 'center')), 'default'])
    if (even)
      headParts.push([
        'footer2.xml',
        'footer',
        hfPart('ftr', footerP(numOuter && pg.mirror ? 'start' : numOuter ? 'end' : 'center')),
        'even'
      ])
  }
  const firstDiff = custom && !!pg.hdrFirst
  if (firstDiff) {
    headParts.push(['header3.xml', 'header', hfPart('hdr', '<w:p/>'), 'first'])
    headParts.push(['footer3.xml', 'footer', hfPart('ftr', '<w:p/>'), 'first'])
  }
  const hfRefs = headParts
    .map(([f, kind, , type], i) => `<w:${kind}Reference w:type="${type}" r:id="rIdHF${i + 1}"/>`)
    .join('')
  return { headParts, hfRefs, even, firstDiff }
}

// שלושה אזורים (doc/headers.js): פסקה אחת עם טאב מרכזי וטאב בקצה – ימין, מרכז, שמאל; השדות כשדות Word
function zoneHeadersFooters(meta, pg, textRun, hfPart) {
  const width = Math.round((pg.w - pg.inner - pg.outer - (pg.gutter || 0)) * 56.7)
  const field = instr =>
    `<w:fldSimple w:instr=" ${instr} \\* MERGEFORMAT ">${textRun('1', [], { size: 10 })}</w:fldSimple>`
  const FIELD = { page: 'PAGE', pages: 'NUMPAGES', chapter: 'STYLEREF 1', h1: 'STYLEREF 1', h2: 'STYLEREF 2' }
  const runs = t =>
    zoneParts(t)
      .map(x =>
        x.kind === 'text'
          ? textRun(x.text, [], { size: 10 })
          : x.kind === 'title'
            ? textRun(meta.title || '', [], { size: 10 })
            : field(FIELD[x.kind])
      )
      .join('')
  const tab = '<w:r><w:rPr><w:rtl/></w:rPr><w:tab/></w:r>'
  const para = (z, rule) =>
    `<w:p><w:pPr><w:bidi/><w:tabs><w:tab w:val="center" w:pos="${Math.round(width / 2)}"/><w:tab w:val="left" w:pos="${width}"/></w:tabs>` +
    (rule ? '<w:pBdr><w:bottom w:val="single" w:sz="4" w:space="1" w:color="817965"/></w:pBdr>' : '') +
    `</w:pPr>${runs(z[0])}${tab}${runs(z[1])}${tab}${runs(z[2])}</w:p>`
  const parts = []
  const odd = zonesFor(pg, { odd: true, first: false }),
    ev = zonesFor(pg, { odd: false, first: false })
  const even = !!pg.hdrDiffOddEven
  for (const [kind, tag, key, rule] of [
    ['header', 'hdr', 'top', !!pg.headerRule],
    ['footer', 'ftr', 'bottom', false]
  ]) {
    if (!odd[key] && !(even && ev[key])) continue
    const n = kind === 'header' ? 'header' : 'footer'
    parts.push([n + '1.xml', kind, hfPart(tag, odd[key] ? para(odd[key], rule) : '<w:p/>'), 'default'])
    if (even) parts.push([n + '2.xml', kind, hfPart(tag, ev[key] ? para(ev[key], rule) : '<w:p/>'), 'even'])
  }
  const firstDiff = !!pg.hdrFirst
  if (firstDiff) {
    parts.push(['header3.xml', 'header', hfPart('hdr', '<w:p/>'), 'first'])
    parts.push(['footer3.xml', 'footer', hfPart('ftr', '<w:p/>'), 'first'])
  }
  const hfRefs = parts
    .map(([, kind, , type], i) => `<w:${kind}Reference w:type="${type}" r:id="rIdHF${i + 1}"/>`)
    .join('')
  return { headParts: parts, hfRefs, even, firstDiff }
}
