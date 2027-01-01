// @ts-check
// כותרות עליונות ותחתונות ב־Word – header/footer 1 (אי־זוגי), 2 (זוגי), 3 (עמוד ראשון),
// כותרת רגילה או לפי doc/headers.js, מספר עמוד בשדה PAGE. {פרק} = STYLEREF 1 (רמת כותרת – עובד בכל שפת Word).
import { customHeaders, headerTemplate, headerParts, zonesOn, zoneKind } from '../../doc/headers.js'
import { RULE, zoneParagraphs } from './docxzones.js'

/** picture – שומר תמונה של כותרת בקובץ, ומחזיר את הקשר שלה (docxheads.js)
 * @param {any} meta @param {any} textRun0 @param {(src: string) => any} [picture] @param {boolean} [chapters] יש במסמך כותרת 1 */
export function wordHeadersFooters(meta, textRun0, picture = () => null, chapters = true) {
  const pg = meta.layout.page
  // גופן וגודל הכותרות (hfFont, hfSize) – גם לשדות
  const hfSize = pg.hfSize > 0 ? pg.hfSize : 10
  const textRun = (t, marks, extra = {}) =>
    textRun0(t, marks, {
      ...extra,
      size: extra.size === true ? hfSize : extra.size,
      font: pg.hfFont || extra.font
    })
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
  if (zonesOn(pg)) return zoneHeadersFooters(meta, pg, textRun, hfPart, picture, chapters)
  const headParts = []
  const headerP = jcNum => {
    let inner = ''
    if (headerText)
      inner += `<w:p><w:pPr>${pg.headerRule ? RULE : ''}<w:bidi/><w:jc w:val="center"/></w:pPr>${textRun(headerText, [], { size: true })}</w:p>`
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
          ? textRun(x.text, [], { size: true })
          : x.kind === 'title' || !chapters
            ? textRun(meta.title || '', [], { size: true })
            : `<w:fldSimple w:instr=" STYLEREF 1 \\* MERGEFORMAT ">${textRun(' ', [], { size: true })}</w:fldSimple>`
      )
      .join('')
    let inner = `<w:p><w:pPr>${pg.headerRule ? RULE : ''}<w:bidi/><w:jc w:val="center"/></w:pPr>${runs}</w:p>`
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

// שלושה אזורים (doc/headerzones.js). בכל סוג עמוד – גם זוגי וגם ראשון – הכותרות שנקבעו לו
function zoneHeadersFooters(meta, pg, textRun, hfPart, picture, chapters) {
  const parts = [],
    even = !!pg.hdrDiffOddEven,
    firstDiff = !!pg.hdrFirst,
    /** @type {[string, import('../../doc/headerzones.js').Kind, boolean][]} */
    types = [
      ['default', 'odd', true],
      ['even', 'even', even],
      ['first', 'first', firstDiff]
    ]
  for (const [kind, tag, part] of /** @type {const} */ ([
    ['header', 'hdr', 'top'],
    ['footer', 'ftr', 'bottom']
  ])) {
    const shown = type => zoneKind(pg, part, { odd: type !== 'even', first: type === 'first' })
    if (!types.some(([type, , on]) => on && shown(type))) continue
    types.forEach(([type, zones, on], i) => {
      if (!on) return
      const rule = part === 'top' && !!pg.headerRule,
        xml = shown(type) ? zoneParagraphs(pg, part, zones, { meta, textRun, picture, rule, chapters }) : '<w:p/>'
      parts.push([`${kind}${i + 1}.xml`, kind, hfPart(tag, xml), type])
    })
  }
  const hfRefs = parts
    .map(([, kind, , type], i) => `<w:${kind}Reference w:type="${type}" r:id="rIdHF${i + 1}"/>`)
    .join('')
  return { headParts: parts, hfRefs, even, firstDiff }
}
