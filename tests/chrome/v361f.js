// הערות שוליים בטורים מול Word: meta.settings.footCols נכתב כ־w15:footnoteColumns בכל sectPr, ונקרא חזרה בייבוא
const { exportDOCX } = await import('ky/src/io/export.js')
const { readDocx } = await import('ky/src/io/docx.js')
const { metaFromDocx } = await import('ky/src/io/fileops/open.js')
const { zipParts } = await import('ky/src/io/docx/parts.js')
const { example } = await import('ky/src/doc/examples.js')
const e = example('writing')
const out = async cols => {
  const meta = { ...e.meta, settings: { ...e.meta.settings, footCols: cols } }
  const { blob } = exportDOCX(e.doc, meta, {})
  const buf = await blob.arrayBuffer()
  const xml = new XMLSerializer().serializeToString(await zipParts(buf)('word/document.xml'))
  const back = await readDocx(buf)
  return {
    marks: (xml.match(/<w15:footnoteColumns w:val="\d"\/><\/w:sectPr>/g) || []).length,
    sects: (xml.match(/<\/w:sectPr>/g) || []).length,
    ns: /mc:Ignorable="w15"/.test(xml) && /xmlns:w15=/.test(xml),
    read: back.footCols,
    meta: metaFromDocx('x', back, true).settings.footCols ?? null
  }
}
return { two: await out(2), one: await out(1) }
