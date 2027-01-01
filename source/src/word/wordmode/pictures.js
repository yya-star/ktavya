// Preserve relationship and media identity when only the caption, anchor
// or crop changes. Drawing IDs are distinct even when the pixels are shared.
import { wordImages } from '../../io/export/docximages.js'
import { fingerprint, originOf } from '../../io/pictures/origin.js'
import { X } from '../../io/export/xmlesc.js'
import { captionParagraph } from '../../io/export/docxfields.js'

function catalog(files, relationships) {
  const bySize = new Map()
  if (!relationships) return bySize
  const xml = new DOMParser().parseFromString(relationships, 'application/xml')
  for (const rel of xml.getElementsByTagNameNS('*', 'Relationship')) {
    if (!rel.getAttribute('Type')?.endsWith('/image') || rel.getAttribute('TargetMode') === 'External') continue
    const target = rel.getAttribute('Target')?.replace(/^\/word\//, '')
    const rid = rel.getAttribute('Id')
    if (!target?.startsWith('media/') || !/^[\w.-]+$/.test(rid)) continue
    const data = files['word/' + target]
    if (!data) continue
    if (!bySize.has(data.length)) bySize.set(data.length, [])
    bySize.get(data.length).push({ data, rid, name: target.slice(6) })
  }
  return bySize
}

export function documentPictures(page, { files, text, freeRel, freeDrawing, media, rels }) {
  let sources
  const run = value => '<w:r><w:t xml:space="preserve">' + X(value) + '</w:t></w:r>'
  function allocate(bytes, type) {
    sources ??= catalog(files, text('word/_rels/document.xml.rels'))
    for (const { data, rid, name } of sources.get(bytes.length) || []) {
      if (bytes.every((b, i) => b === data[i])) return { id: freeDrawing(), name, rid }
    }
    // תמונה שצוירה מקובץ EMF, ‏WMF או TIFF: המסמך ממשיך להפנות לקובץ עצמו
    const origin = type === 'png' && originOf(bytes),
      source = origin && sources.get(parseInt(origin, 36))?.find(f => fingerprint(f.data) === origin)
    if (source) return { id: freeDrawing(), name: source.name, rid: source.rid }
    const rid = freeRel('rIdKtavya')
    let name = 'ktavya-image' + (media.length + 1) + '.' + type
    while (files['word/media/' + name]) name = 'k' + name
    media.push(['word/media/' + name, bytes, type])
    rels.push(
      `<Relationship Id="${rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${name}"/>`
    )
    return { id: freeDrawing(), name, rid }
  }
  return wordImages(page, run, { allocate }, n => captionParagraph(n.attrs, run))
}
