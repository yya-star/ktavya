// @ts-check
// אריזת קובץ ה־DOCX – Content_Types, קשרים, settings, core, customXml (הגדרות רושם), zip.
import { zipSync, strToU8 } from 'fflate'
import { X } from './xmlesc.js'
import { numberDrawings } from './docxart.js'
import { tabGapXml } from './docxframe.js'
import { HINTS_NS } from '../../doc/wordhints.js'
import { decorSettings, relsXml } from './docxdecor.js'
import { coreXml, markFinal } from '../docxcore.js'

export const KTAVYA_NS = 'urn:ktavya:meta'

// החלקים שכבר נכתבו ב־docx.js: refs – הפניות וקישורים, comments – הערות מגיה, headFoot – כותרות עליונות ותחתונות,
// numbering – רשימות ממוספרות, images – תמונות
export function packDocx(
  meta,
  opts,
  {
    NS,
    documentXml,
    stylesXml,
    fnXml,
    enXml,
    refs,
    comments,
    headFoot,
    numbering,
    images,
    groups,
    modeOf,
    hints = [],
    titles = [],
    dividers = [],
    ornaments = null
  }
) {
  const pg = meta.layout.page,
    media = images.media,
    charts = images.shapes.parts(),
    { headParts, even, rels, pictures } = headFoot,
    backdrop = decorSettings(meta)
  // הגדרות החיבור (מערכות, סגנונות, עימוד) נשמרות בחלק XML מותאם, ש־Word משמר בשמירה. בייבוא חזרה הן משוחזרות
  const ktMeta = JSON.stringify({
    v: 1,
    // הזחות הפסקה ב־w:ind חושבו לפי גודל הגופן של הפסקה (ולא 12 נקודות קבוע) – לקריאה חזרה ב־io/docx/read.js
    indentUnit: 'size',
    systems: meta.systems,
    styles: meta.styles,
    layout: meta.layout,
    layouts: meta.layouts,
    settings: meta.settings.comments ? { ...meta.settings, comments: comments.included } : meta.settings,
    profiles: meta.profiles,
    profile: meta.profile,
    title: meta.title,
    ...(Object.keys(images.objects).length ? { objects: images.objects } : {}),
    ...(Object.keys(images.caps).length ? { caps: images.caps } : {}),
    ...(Object.keys(refs.blocks.own).length ? { refBlocks: refs.blocks.own } : {}),
    ...(titles.length ? { titles } : {}),
    ...(dividers.length ? { dividers } : {}),
    ...(ornaments ? { ornaments } : {})
  })
  const files = {
    '[Content_Types].xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/footnotes.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footnotes+xml"/><Override PartName="/word/endnotes.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.endnotes+xml"/><Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/customXml/itemProps1.xml" ContentType="application/vnd.openxmlformats-officedocument.customXmlProperties+xml"/>${[...new Set([...media, ...pictures].map(m => m.ext))].map(e => `<Default Extension="${e}" ContentType="image/${e === 'jpg' ? 'jpeg' : e}"/>`).join('')}${numbering.any ? '<Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/>' : ''}${headParts.map(([f, kind]) => `<Override PartName="/word/${f}" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.${kind}+xml"/>`).join('')}${comments.any ? comments.contentType : ''}${charts.types}</Types>`,
    '_rels/.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`,
    'word/_rels/document.xml.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footnotes" Target="footnotes.xml"/><Relationship Id="rIdEn" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/endnotes" Target="endnotes.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/><Relationship Id="rIdKt" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/customXml" Target="../customXml/item1.xml"/>${numbering.any ? '<Relationship Id="rIdNum" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/>' : ''}${media.map(m => `<Relationship Id="${m.rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${m.name}"/>`).join('')}${refs.relsXml()}${headParts.map(([f, kind], i) => `<Relationship Id="rIdHF${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${kind}" Target="${f}"/>`).join('')}${comments.any ? comments.rel : ''}${charts.rels}</Relationships>`,
    'word/document.xml': documentXml,
    'word/styles.xml': stylesXml,
    'word/footnotes.xml': fnXml,
    'word/endnotes.xml': enXml,
    'word/settings.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:settings ${NS}>${backdrop.display}${pg.mirror ? '<w:mirrorMargins/>' : ''}${backdrop.around}${meta.settings.track ? '<w:trackRevisions/>' : ''}${tabGapXml(meta)}${even ? '<w:evenAndOddHeaders/>' : ''}${refs.fields ? '<w:updateFields w:val="true"/>' : ''}<w:footnotePr><w:footnote w:id="-1"/><w:footnote w:id="0"/></w:footnotePr><w:endnotePr><w:endnote w:id="-1"/><w:endnote w:id="0"/></w:endnotePr><w:themeFontLang w:bidi="he-IL"/></w:settings>`,
    'docProps/core.xml': coreXml(meta)
  }
  files['customXml/item1.xml'] =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><ktavya xmlns="${KTAVYA_NS}" version="1">${X(ktMeta)}</ktavya>`
  files['customXml/itemProps1.xml'] =
    `<?xml version="1.0" encoding="UTF-8" standalone="no"?><ds:datastoreItem ds:itemID="{6B1D2C3A-7E4F-4A5B-9C8D-1E2F3A4B5C6D}" xmlns:ds="http://schemas.openxmlformats.org/officeDocument/2006/customXml"><ds:schemaRefs><ds:schemaRef ds:uri="${KTAVYA_NS}"/></ds:schemaRefs></ds:datastoreItem>`
  files['customXml/_rels/item1.xml.rels'] =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/customXmlProps" Target="itemProps1.xml"/></Relationships>`
  // רמזי עיצוב לפסקאות (doc/wordhints.js) – חלק נסתר שני, רק כשיש רמזים
  if (hints.length) {
    files['customXml/item2.xml'] =
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><hints xmlns="${HINTS_NS}" version="1">${X(JSON.stringify(Object.fromEntries(hints)))}</hints>`
    files['customXml/itemProps2.xml'] =
      `<?xml version="1.0" encoding="UTF-8" standalone="no"?><ds:datastoreItem ds:itemID="{6B1D2C3A-7E4F-4A5B-9C8D-1E2F3A4B5C6E}" xmlns:ds="http://schemas.openxmlformats.org/officeDocument/2006/customXml"><ds:schemaRefs><ds:schemaRef ds:uri="${HINTS_NS}"/></ds:schemaRefs></ds:datastoreItem>`
    files['customXml/_rels/item2.xml.rels'] = files['customXml/_rels/item1.xml.rels'].replace(
      'itemProps1',
      'itemProps2'
    )
    files['[Content_Types].xml'] = files['[Content_Types].xml'].replace(
      '</Types>',
      '<Override PartName="/customXml/itemProps2.xml" ContentType="application/vnd.openxmlformats-officedocument.customXmlProperties+xml"/></Types>'
    )
    files['word/_rels/document.xml.rels'] = files['word/_rels/document.xml.rels'].replace(
      '</Relationships>',
      '<Relationship Id="rIdKtHints" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/customXml" Target="../customXml/item2.xml"/></Relationships>'
    )
  }
  /** @type {Record<string, Uint8Array>} */
  const z = {}
  for (const [f, , xml] of headParts) files['word/' + f] = xml
  for (const [f, xml] of Object.entries(rels)) files[`word/_rels/${f}.rels`] = relsXml(xml)
  if (numbering.any) files['word/numbering.xml'] = numbering.numberingXml()
  if (comments.any) Object.assign(files, comments.parts())
  // קישורים חיצוניים בתוך הערות שוליים / סיום
  for (const part of ['footnotes', 'endnotes']) {
    const x = refs.relsXml(part)
    if (x)
      files[`word/_rels/${part}.xml.rels`] =
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${x}</Relationships>`
  }
  if (meta.settings.final)
    markFinal(
      name => files[name] || null,
      (name, xml) => (files[name] = xml),
      true
    )
  numberDrawings(files)
  for (const [k, v] of Object.entries(files)) z[k] = strToU8(v)
  for (const [k, v] of Object.entries(charts.files)) z[k] = typeof v === 'string' ? strToU8(v) : v
  for (const m of media) z['word/media/' + m.name] = m.bytes
  for (const picture of pictures) z['word/media/' + picture.name] = picture.bytes
  const report = groups
    .filter(g => g.ids.length)
    .map(
      g =>
        `${g.sys.name}: ${g.ids.length} הערות – ${{ end: 'סדרה בסוף החיבור עם קישורים דו-כיווניים', footnote: 'הערות שוליים של Word', endnote: 'הערות סיום של Word', inline: 'משולב בגוף בסוגריים', omit: 'הושמט' }[modeOf(g.sys.id)]}`
    )
  // הערת מגיה בתוך הערת שוליים נכתבת כמו ש־Word עצמו כותב אותה (בתוך footnotes.xml).
  // Word תומך בזה; LibreOffice (נבדק ב־24.2) לא פותח קובץ כזה בכלל – לכן מודיעים.
  if (/commentReference/.test((files['word/footnotes.xml'] || '') + (files['word/endnotes.xml'] || '')))
    report.push('יש הערות מגיה בתוך הערות שוליים: Word פותח את הקובץ, אבל LibreOffice לא יודע לפתוח קובץ כזה')
  // תבנית Word (.dotx) – אותו קובץ, רק סוג החלק הראשי "template"
  if (opts.template)
    z['[Content_Types].xml'] = strToU8(
      files['[Content_Types].xml'].replace('wordprocessingml.document.main+xml', 'wordprocessingml.template.main+xml')
    )
  return {
    blob: new Blob([zipSync(z)], {
      type: opts.template
        ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.template'
        : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    }),
    report
  }
}
