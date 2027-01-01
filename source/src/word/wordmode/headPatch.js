// @ts-check
// הכותרות העליונות והתחתונות שנערכו (headParts.js), בשמירה של מסמך Word
import { strToU8 } from 'fflate'
import { relsXml } from '../../io/export/docxdecor.js'
import { addLinks } from './headLinks.js'
import { eachSection } from './sections.js'

const DOC = 'word/document.xml',
  DOC_RELS = 'word/_rels/document.xml.rels',
  REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'

// מה שבא אחרי titlePg במאפייני המקטע
const AFTER_TITLE = /<w:(?:textDirection|bidi|rtlGutter|docGrid|printerSettings|sectPrChange)\b|<\/w:sectPr>/

/** הכותרות שנערכו, בקובץ שנשמר
 * @param {{ files: Record<string, Uint8Array>, text: (name: string) => string | null, meta: any, pkg: any }} o */
export function patchHeads({ files, text, meta, pkg }) {
  const { heads = {}, headRels = {}, firstHead } = meta.word,
    fresh = []
  for (const [path, xml] of Object.entries(heads)) {
    const own = /^word\/(header|footer)Roshem-(default|first|even)\.xml$/.exec(path)
    // כותרת שנוספה לעמוד הראשון, ואחר כך ירד ההבדל בינו לבין השאר
    if (own?.[2] === 'first' && firstHead === false) continue
    // כותרת של רושם שכבר נשמרה בקובץ היא כמו כל כותרת שבו
    if (own && !files[path]) fresh.push({ path, part: own[1], type: own[2] })
    files[path] = strToU8(xml)
    if (headRels[path]) addLinks(path, headRels[path], pkg.headFiles || {}, files, text)
  }
  if (!fresh.length && firstHead == null) return
  let rels = (text(DOC_RELS) || relsXml('')).replace(
      /<Relationships\b([^>]*?)\s*\/>/,
      '<Relationships$1></Relationships>'
    ),
    types = text('[Content_Types].xml') || '',
    xml = text(DOC) || ''
  const refs = fresh.map(({ path, part, type }) => {
    const id = `rId-${part}-${type}-roshem`
    rels = rels.replace(
      '</Relationships>',
      () => `<Relationship Id="${id}" Type="${REL}/${part}" Target="${path.slice(5)}"/></Relationships>`
    )
    types = types.replace(
      '</Types>',
      () =>
        `<Override PartName="/${path}" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.${part}+xml"/></Types>`
    )
    return `<w:${part}Reference xmlns:r="${REL}" w:type="${type}" r:id="${id}"/>`
  })
  if (!/<w:sectPr\b/.test(xml)) xml = xml.replace(/(?=<\/w:body>(?![\s\S]*<\/w:body>))/, '<w:sectPr></w:sectPr>')
  xml = eachSection(xml, (section, i) => {
    if (i) return section
    let out = section.replace(/^<w:sectPr\b[^>]*>/, open => open + refs.join(''))
    if (firstHead == null) return out
    out = out.replace(/<w:titlePg\b[^>]*>/, '')
    return firstHead ? out.replace(AFTER_TITLE, after => '<w:titlePg/>' + after) : out
  })
  files[DOC] = strToU8(xml)
  files[DOC_RELS] = strToU8(rels)
  files['[Content_Types].xml'] = strToU8(types)
}
