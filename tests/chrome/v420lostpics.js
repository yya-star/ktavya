// תמונה שהקובץ שלה חסר, מקושר מבחוץ או מסוג לא מוכר במסמך Word: במקומה עומד ציון שאומר למה, והציון לא נכתב במסמך –
// לא בשמירה בלי עריכה ולא אחרי עריכה של הטקסט שלידו
const { zipSync, strToU8 } = await import('fflate')
const { readDocx, zipParts } = await import('ky/src/io/docx.js')
const { writeWordDocx } = await import('ky/src/word/wordmode.js')
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')

const NS =
  'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture" xmlns:v="urn:schemas-microsoft-com:vml"'
const drawing = (n, how) =>
  `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="1800000" cy="720000"/><wp:docPr id="${n}" name="Picture ${n}"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${n}" name="p"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip ${how}/></pic:blipFill><pic:spPr/></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`
const t = text => `<w:r><w:t xml:space="preserve">${text}</w:t></w:r>`,
  p = (...runs) => `<w:p>${runs.join('')}</w:p>`
const rel = (id, type, target, mode = '') =>
  `<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${type}" Target="${target}"${mode}/>`
const RELS = '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
  MAIN = 'application/vnd.openxmlformats-officedocument.wordprocessingml.',
  cell = inside => `<w:tc><w:tcPr><w:tcW w:w="3000" w:type="dxa"/></w:tcPr>${inside}</w:tc>`
const source = zipSync({
  '[Content_Types].xml': strToU8(
    `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="xyz" ContentType="image/x-xyz"/><Override PartName="/word/document.xml" ContentType="${MAIN}document.main+xml"/><Override PartName="/word/styles.xml" ContentType="${MAIN}styles+xml"/></Types>`
  ),
  '_rels/.rels': strToU8(`${RELS}${rel('rId1', 'officeDocument', 'word/document.xml')}</Relationships>`),
  'word/_rels/document.xml.rels': strToU8(
    `${RELS}${rel('rId1', 'image', 'https://example.com/pics/%D7%A2%D7%A0%D7%9F.png', ' TargetMode="External"')}${rel('rId2', 'image', 'media/gone.png')}${rel('rId3', 'image', 'media/a.xyz')}${rel('rId9', 'styles', 'styles.xml')}</Relationships>`
  ),
  'word/media/a.xyz': strToU8('xyz'),
  'word/styles.xml': strToU8(
    `<w:styles ${NS}><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style></w:styles>`
  ),
  'word/document.xml': strToU8(
    `<w:document ${NS}><w:body>${p(drawing(1, 'r:link="rId1"'))}${p(t('ענן '), drawing(2, 'r:embed="rId2"'), t(' גשם'))}${p(t('רוח '), drawing(3, 'r:embed="rId3"'))}<w:tbl><w:tblPr/><w:tblGrid><w:gridCol w:w="3000"/><w:gridCol w:w="3000"/></w:tblGrid><w:tr>${cell(p('<w:r><w:pict><v:shape style="width:60pt;height:40pt"><v:imagedata r:id="rId7"/></v:shape></w:pict></w:r>'))}${cell(p(t('קשת')))}</w:tr></w:tbl>${p(t('סוף'))}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr></w:body></w:document>`
  )
})
const unzip = async bytes => {
  const read = zipParts(bytes.slice().buffer),
    all = {}
  for (const name of read.names()) all[name] = new TextDecoder().decode(await read(name, true))
  return all
}
const lines = doc => {
  const out = []
  doc.descendants(n => {
    if (n.isTextblock) out.push(n.textContent)
  })
  return out
}
const out = {}
const converted = await readDocx(source.slice().buffer)
out.converted = { lines: lines(converted.doc), warnings: converted.warnings }

await F.openFile(new File([source], 'תמונות.docx'))
await new Promise(r => setTimeout(r, 800))
const v = app.view
out.word = {
  on: !!app.meta.word,
  lines: lines(v.state.doc),
  // הציון הוא אובייקט אחד ולא טקסט שאפשר לערוך, והוא תופס את המקום של התמונה
  marks: [...v.dom.querySelectorAll('.wo-lost')].map(e => {
    const { width, height } = e.getBoundingClientRect()
    return e.style.width ? `${Math.round(width / 3.78)}×${Math.round(height / 3.78)}` : 'לפי הטקסט'
  })
}
const before = await unzip(source)
const save = async () => {
  const parts = await unzip((await writeWordDocx(v.state.doc, app.meta, app.tab.wordPkg)).bytes),
    xml = parts['word/document.xml']
  return {
    changed: Object.keys(parts).filter(k => parts[k] !== before[k]),
    lost: Object.keys(before).filter(k => !(k in parts)),
    note: /\[תמונה/.test(xml),
    pictures: [...xml.matchAll(/r:(?:embed|link|id)="(\w+)"/g)].map(m => m[1]).join(' '),
    text: [...xml.matchAll(/<w:t[^>]*>([^<]*)/g)].map(m => m[1]).join('|')
  }
}
out.unedited = await save()
// ליד הציון: לפניו, אחריו ובתא
const at = word => {
  let found = -1
  v.state.doc.descendants((n, pos) => {
    if (n.isText && n.text.includes(word)) found = pos + n.text.indexOf(word) + word.length
  })
  return found
}
for (const word of ['ענן', 'גשם', 'רוח']) v.dispatch(v.state.tr.insertText('־ברק', at(word)))
out.edited = await save()
return out
