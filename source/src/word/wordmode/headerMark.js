// @ts-check
// סימן מים בשמירה של מסמך Word: הסימן הקודם יוצא מכל הכותרות העליונות והחדש נכנס אליהן. לסוג עמוד שאין לו כותרת
// (ראשון, זוגי) נוצרת כותרת ריקה, אחרת הסימן היה חסר בו
import { strToU8 } from 'fflate'
import { decorOf } from '../../doc/pagedecor.js'
import { watermarkShapes } from '../../io/docx/decor.js'
import {
  emptyHeader,
  imageRel,
  intoHeader,
  relsXml,
  watermarkPicture,
  watermarkRun
} from '../../io/export/docxdecor.js'
import { eachSection } from './sections.js'

const DOC_RELS = 'word/_rels/document.xml.rels'
const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
const isOn = tag => !!tag && !/w:val="(?:0|false|off)"/.test(tag)
const relsOf = path => path.replace(/([^/]+)$/, '_rels/$1.rels')
/** שם או מזהה שעוד לא בשימוש @param {string} base @param {(name: string) => boolean} taken */
function free(base, taken) {
  let k = 1
  while (taken(base + k)) k++
  return base + k
}

/** הכותרת בלי סימן המים שלה @param {string} xml */
function withoutMark(xml) {
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  if (doc.getElementsByTagName('parsererror').length) return xml
  const shapes = watermarkShapes(doc.documentElement)
  if (!shapes.length) return xml
  for (const shape of shapes) {
    let run = /** @type {Element | null} */ (shape)
    while (run && !(run.localName === 'r' && run.namespaceURI === W)) run = run.parentElement
    const content = run?.parentElement
    ;(run || shape).remove()
    // הפקד שבו Word עוטף סימן מים מהגלריה, אם לא נשאר בו כלום
    if (content?.localName === 'sdtContent' && !content.children.length) content.parentElement?.remove()
  }
  return new XMLSerializer().serializeToString(doc)
}

/** @param {{ files: Record<string, Uint8Array>, text: (name: string) => string | null, meta: any }} o */
export function patchWatermark({ files, text, meta }) {
  const { mark } = decorOf(meta),
    evenOdd = isOn(/<w:evenAndOddHeaders\b[^>]*>/.exec(text('word/settings.xml') || '')?.[0])
  let rels = (text(DOC_RELS) || relsXml('')).replace(
      /<Relationships\b([^>]*?)\s*\/>/,
      '<Relationships$1></Relationships>'
    ),
    types = text('[Content_Types].xml') || ''
  const targets = new Map(
    [...rels.matchAll(/<Relationship\b[^>]*>/g)].map(([rel]) => {
      const to = (/\bTarget="([^"]*)"/.exec(rel)?.[1] || '').replace(/^\//, '')
      return [/\bId="([^"]*)"/.exec(rel)?.[1] || '', to.startsWith('word/') ? to : 'word/' + to.replace(/^\.\//, '')]
    })
  )
  const addRel = rel => (rels = rels.replace('</Relationships>', rel + '</Relationships>')),
    addType = xml => (types = types.replace('</Types>', xml + '</Types>'))

  /** @type {Set<string>} */
  const headers = new Set(),
    known = new Set() // סוגי הכותרות שכבר יש, גם בירושה מהמקטע הקודם
  const xml = eachSection(text('word/document.xml') || '', section => {
    for (const [ref] of section.matchAll(/<w:headerReference\b[^>]*>/g)) {
      known.add(/\bw:type="([^"]*)"/.exec(ref)?.[1] || 'default')
      const path = targets.get(/\br:id="([^"]*)"/.exec(ref)?.[1] || '')
      if (path && files[path]) headers.add(path)
    }
    if (!mark) return section
    const title = isOn(/<w:titlePg\b[^>]*>/.exec(section)?.[0]),
      missing = ['default', ...(evenOdd ? ['even'] : []), ...(title ? ['first'] : [])].filter(t => !known.has(t))
    const refs = missing.map(type => {
      const rid = free('rIdKtavyaHeader', id => rels.includes(`"${id}"`)),
        name = free('headerKtavya', n => !!files[`word/${n}.xml`]) + '.xml'
      files['word/' + name] = strToU8(emptyHeader())
      headers.add('word/' + name)
      known.add(type)
      addRel(
        `<Relationship Id="${rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="${name}"/>`
      )
      addType(
        `<Override PartName="/word/${name}" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>`
      )
      // הקידומת r מוגדרת כאן, כי במסמך עצמו אולי אין לה הגדרה
      return `<w:headerReference xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" w:type="${type}" r:id="${rid}"/>`
    })
    return section.replace(/^<w:sectPr\b[^>]*>/, open => open + refs.join(''))
  })
  files['word/document.xml'] = strToU8(xml)

  const picture = watermarkPicture(meta)
  let image = ''
  if (picture) {
    image = free('watermark', n => !!files[`word/media/${n}.${picture.ext}`]) + '.' + picture.ext
    files['word/media/' + image] = picture.bytes
    if (!new RegExp(`Extension="${picture.ext}"`, 'i').test(types))
      addType(
        `<Default Extension="${picture.ext}" ContentType="image/${picture.ext === 'jpg' ? 'jpeg' : picture.ext}"/>`
      )
  }
  let index = 0
  for (const path of headers) {
    let rid = ''
    if (image) {
      const own = (text(relsOf(path)) || relsXml('')).replace(
        /<Relationships\b([^>]*?)\s*\/>/,
        '<Relationships$1></Relationships>'
      )
      rid = free('rIdKtavyaMark', id => own.includes(`"${id}"`))
      files[relsOf(path)] = strToU8(own.replace('</Relationships>', imageRel(rid, image) + '</Relationships>'))
    }
    const plain = withoutMark(text(path) || '')
    files[path] = strToU8(mark ? intoHeader(plain, watermarkRun(meta, ++index, rid)) : plain)
  }
  files[DOC_RELS] = strToU8(rels)
  files['[Content_Types].xml'] = strToU8(types)
}
