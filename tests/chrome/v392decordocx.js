// רקע העמוד ומספרי השורות ב־Word: ייצוא וקריאה חזרה, קובץ שנערך ב־Word בינתיים, סימני מים כמו ש־Word כותב, ומצב תאימות
// Word – רק מה ששונה נכתב, וכל השאר בקובץ נשאר כמו שהיה
const { zipSync, strToU8 } = await import('fflate')
const { zipParts } = await import('ky/src/io/docx/parts.js')
const { docState } = await import('ky/src/ctx/doc.js')
const { runCommand } = await import('ky/src/commands.js')
const { applyDecor } = await import('ky/src/commands/pagedecor.js')
const M = await import('ky/src/doc/model.js')
const D = await import('ky/src/doc/pagedecor.js')
const F = await import('ky/src/io/fileops.js')
const PL = await import('ky/src/ui/pages/printlayout.js')
const { exportDOCX } = await import('ky/src/io/export/docx.js')
const { docxRisks } = await import('ky/src/io/export/docxwarn.js')
const { readDocx } = await import('ky/src/io/docx/read.js')
const { writeWordDocx } = await import('ky/src/word/wordmode.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const { TextSelection } = await import('prosemirror-state')
const w = ms => new Promise(r => setTimeout(r, ms))
const o = {}
const T = 'והנה בגמרא מבואר שהדין כך הוא, ואף שיש מקום לומר אחרת. '
const P = (n, a = {}) => S.nodes.paragraph.create({ id: newId(), ...a }, S.text(T.repeat(n)))
const canvas = Object.assign(document.createElement('canvas'), { width: 60, height: 30 })
canvas.getContext('2d').fillRect(5, 5, 30, 20)
const picture = { kind: 'pic', src: canvas.toDataURL(), w: 60, h: 30, scale: 0, wash: true }
const files = async blob => {
  const read = zipParts(await new Blob([blob]).arrayBuffer()),
    out = {}
  for (const k of read.names()) {
    const bytes = await read(k, true)
    out[k] = /\.(xml|rels)$/.test(k) ? new TextDecoder().decode(bytes) : bytes
  }
  return out
}
const pack = parts =>
  zipSync(Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, typeof v === 'string' ? strToU8(v) : v])))
const short = d => JSON.parse(JSON.stringify(d, (k, v) => (k === 'src' ? v.length > 50 : v)))
const wellFormed = parts =>
  Object.entries(parts).every(
    ([k, v]) =>
      typeof v !== 'string' || !new DOMParser().parseFromString(v, 'application/xml').querySelector('parsererror')
  )
const all = (xml, re) => (xml.match(re) || []).join(' ')

// ---------- ייצוא וקריאה חזרה ----------
const base = PL.applyNewDocLayout(M.newDocMeta('רקע'))
const doc = S.nodes.doc.create(null, [
  P(2),
  P(1, { noLineNum: true }),
  S.nodes.section_break.create({ id: newId(), start: 'page' }),
  P(2)
])
const make = (decor, change = () => {}) => {
  const meta = structuredClone(base)
  meta.settings.decor = decor
  change(meta)
  return meta
}
const cases = {
  text: make(
    {
      mark: { ...D.TEXT_MARK, text: 'סודי "ביותר" & עוד' },
      border: { ...D.BORDER, style: 'thickthin', width: 3, on: 'notFirst', color: '#1d4e89' },
      color: { c: '#fff1b8', print: true },
      lines: { mode: 'section', start: 5, by: 2, dist: 8 }
    },
    meta =>
      Object.assign(meta.layout.page, { header: true, hdrFirst: true, hdrDiffOddEven: true, hdrOdd: 'א', hdrEven: 'ב' })
  ),
  picture: make({
    mark: picture,
    border: { ...D.BORDER, style: 'flowers', width: 15, from: 'text', dist: { t: 1, r: 4, b: 1, l: 4 }, hf: false },
    lines: D.LINES
  }),
  flat: make({
    mark: { ...D.TEXT_MARK, text: 'דחוף', size: 60, slant: false, soft: false, color: '#ff0000' },
    border: { ...D.BORDER, style: 'wave', sides: 'tb', on: 'first' }
  }),
  none: make(undefined)
}
for (const [name, meta] of Object.entries(cases)) {
  const { blob } = exportDOCX(doc, meta),
    parts = await files(blob),
    back = await readDocx(await blob.arrayBuffer()),
    xml = parts['word/document.xml'],
    foreign = { ...parts }
  for (const k of Object.keys(foreign)) if (k.startsWith('customXml/')) delete foreign[k]
  const converted = await readDocx(pack(foreign).buffer)
  o[name] = {
    ok: wellFormed(parts),
    borders: (xml.match(/<w:pgBorders[^>]*>/g) || []).map(x => /display="(\w+)"/.exec(x)[1]).join(' '),
    lines: all(xml, /<w:lnNumType[^>]*>/g),
    order: /<w:pgMar[^>]*\/>(<w:pgBorders.*?<\/w:pgBorders>)?(<w:lnNumType[^>]*\/>)?<w:pgNumType/.test(xml),
    background: all(xml, /<w:background[^>]*>/g) + all(parts['word/settings.xml'], /<w:(display|bordersDo)\w*\/>/g),
    headers: Object.keys(parts)
      .filter(k => /word\/header/.test(k))
      .map(k => k.slice(5, 12) + ':' + /WaterMark|Watermark/.test(parts[k])),
    media: Object.keys(parts).filter(k => /media|_rels\/header/.test(k)).length,
    skip: back.doc.children.map(n => n.attrs.noLineNum || 0).join(''),
    // קובץ של רושם חוזר בדיוק כמו שהיה
    same: JSON.stringify(D.decorOf(F.metaFromDocx('א', back))) === JSON.stringify(D.decorOf(meta)),
    // וקובץ בלי ההגדרות של רושם – לפי מה שכתוב ב־Word עצמו
    foreign: short(D.decorOf(F.metaFromDocx('א', converted))),
    risks: docxRisks(doc, meta).filter(x => x.includes('מעוטרת')).length
  }
}

// ---------- הקובץ נערך ב־Word: מה ששונה שם גובר, והשאר כמו שהיה ----------
{
  const parts = await files(exportDOCX(doc, cases.picture).blob)
  parts['word/document.xml'] = parts['word/document.xml'].replace(/<w:lnNumType[^>]*\/>/g, '')
  const meta = F.metaFromDocx('א', await readDocx(pack(parts).buffer))
  o.edited = { lines: D.decorOf(meta).lines, border: D.decorOf(meta).border.style, mark: D.decorOf(meta).mark.scale }
}

// ---------- סימן מים כמו ש־Word כותב (בתוך פקד מהגלריה, צבע בשם, שקיפות בשבר) ----------
const NS =
  'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office"'
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/'
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
const para = (text, props = '') =>
  `<w:p><w:pPr>${props}<w:bidi/></w:pPr><w:r><w:rPr><w:rtl/></w:rPr><w:t>${text}</w:t></w:r></w:p>`
const wordFile = ({ sect = '', header = null, rels = '', extra = {}, settings = '' }) => ({
  '[Content_Types].xml': `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`,
  '_rels/.rels': `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}officeDocument" Target="word/document.xml"/></Relationships>`,
  'word/_rels/document.xml.rels': `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId3" Type="${REL}settings" Target="settings.xml"/>${header ? `<Relationship Id="rId7" Type="${REL}header" Target="header1.xml"/>` : ''}</Relationships>`,
  'word/settings.xml': `${HEAD}<w:settings ${NS}><w:zoom w:percent="100"/>${settings}<w:defaultTabStop w:val="720"/></w:settings>`,
  'word/document.xml': `${HEAD}<w:document ${NS}><w:body>${para('פסקה ראשונה')}${para('פסקה שנייה', '<w:suppressLineNumbers/>')}${para('פסקה שלישית', '<w:keepNext/>')}<w:sectPr>${header ? '<w:headerReference w:type="default" r:id="rId7"/>' : ''}<w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/>${sect}<w:cols w:space="708"/><w:bidi/></w:sectPr></w:body></w:document>`,
  ...(header ? { 'word/header1.xml': `${HEAD}<w:hdr ${NS}>${header}</w:hdr>` } : {}),
  ...(rels
    ? {
        'word/_rels/header1.xml.rels': `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels}</Relationships>`
      }
    : {}),
  ...extra
})
const gallery = `<w:sdt><w:sdtPr><w:docPartObj><w:docPartGallery w:val="Watermarks"/></w:docPartObj></w:sdtPr><w:sdtContent><w:r><w:pict><v:shape id="PowerPlusWaterMarkObject1" type="#_x0000_t136" style="position:absolute;margin-left:0;margin-top:0;width:412.4pt;height:247.45pt;rotation:315;z-index:-251657216" fillcolor="silver" stroked="f"><v:fill opacity="32768f"/><v:textpath style="font-family:&quot;David&quot;;font-size:1pt" string="טיוטה 1"/></v:shape></w:pict></w:r></w:sdtContent></w:sdt>`
const withText = wordFile({
  header: `<w:p><w:pPr><w:bidi/></w:pPr>${gallery}<w:r><w:t>כותרת של המסמך</w:t></w:r></w:p>`,
  sect: '<w:pgBorders w:offsetFrom="page"><w:top w:val="thickThinSmallGap" w:sz="24" w:space="20" w:color="auto"/><w:left w:val="thickThinSmallGap" w:sz="24" w:space="20" w:color="auto"/><w:bottom w:val="thinThickSmallGap" w:sz="24" w:space="20" w:color="auto"/><w:right w:val="thinThickSmallGap" w:sz="24" w:space="20" w:color="auto"/></w:pgBorders><w:lnNumType w:countBy="5"/>'
})
const withPicture = wordFile({
  header:
    '<w:p><w:r><w:pict><v:shape id="WordPictureWatermark5" type="#_x0000_t75" style="position:absolute;width:90pt;height:45pt;z-index:-251657216"><v:imagedata r:id="rId1" o:title="לוגו" gain="19661f" blacklevel="22938f"/></v:shape></w:pict></w:r></w:p>',
  rels: `<Relationship Id="rId1" Type="${REL}image" Target="media/image1.png"/>`,
  extra: { 'word/media/image1.png': Uint8Array.from(atob(picture.src.split(',')[1]), c => c.charCodeAt(0)) },
  sect: '<w:pgBorders><w:top w:val="apples" w:sz="12" w:space="1" w:color="auto"/><w:bottom w:val="apples" w:sz="12" w:space="1" w:color="auto"/></w:pgBorders>'
})
for (const [name, parts] of Object.entries({ withText, withPicture })) {
  const back = await readDocx(pack(parts).buffer)
  o[name] = { ...short(back.decor), warn: back.warnings.filter(x => x.includes('מסגרת')).length }
}

// ---------- מצב תאימות Word ----------
const openWord = async parts => {
  await F.openWord(new File([pack(parts)], 'מסמך.docx'))
  await w(900)
}
const save = async () => {
  const { bytes, report } = await writeWordDocx(docState.view.state.doc, docState.meta, docState.tab.wordPkg)
  const parts = await files(bytes)
  return {
    parts,
    report,
    back: await readDocx(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), { word: true })
  }
}
await openWord(withText)
const sheet = () => document.querySelector('.pw-sheet')
o.wordOpen = {
  word: !!docState.meta.word,
  decor: short(D.decorOf(docState.meta)),
  drawn: [sheet().querySelector('.pgd-text').dataset.text, sheet().querySelectorAll('.pgd-border path').length],
  skip: docState.view.state.doc.children.map(n => n.attrs.noLineNum || 0).join('')
}
{
  const { parts, report } = await save()
  o.wordSame = {
    ...report,
    same: ['word/document.xml', 'word/header1.xml', 'word/settings.xml'].every(k => parts[k] === withText[k])
  }
}
// שינוי הגבול ומספרי השורות בלבד: הכותרת וסימן המים לא נגעו
applyDecor('border', {
  ...D.BORDER,
  style: 'dashed',
  on: 'first',
  from: 'text',
  hf: false,
  dist: { t: 1, r: 4, b: 1, l: 4 }
})
applyDecor('lines', null)
{
  const { parts, back, report } = await save()
  o.wordBorder = {
    ok: wellFormed(parts),
    kept: report.kept,
    border: JSON.stringify(back.decor.border) === JSON.stringify(D.decorOf(docState.meta).border),
    lines: back.decor.lines,
    header: parts['word/header1.xml'] === withText['word/header1.xml'],
    settings: all(parts['word/settings.xml'], /<w:\w+/g)
  }
}
// סימן מים אחר, צבע עמוד, ופסקה בלי מספור
runCommand('watermark_copy')
applyDecor('color', { c: '#dceaf7' })
docState.view.dispatch(
  docState.view.state.tr.setSelection(
    TextSelection.create(docState.view.state.doc, docState.view.state.doc.content.size - 3)
  )
)
runCommand('line_numbers_skip')
{
  const { parts, back, report } = await save()
  const last = parts['word/document.xml'].split(/<w:p[ >]/).find(x => x.includes('פסקה שלישית'))
  o.wordMark = {
    ok: wellFormed(parts),
    kept: report.kept,
    text: back.decor.mark.text,
    marks: (parts['word/header1.xml'].match(/WaterMarkObject/g) || []).length,
    gallery: parts['word/header1.xml'].includes('Watermarks'),
    header: parts['word/header1.xml'].includes('כותרת של המסמך'),
    color: back.decor.color,
    settings: all(parts['word/settings.xml'], /<w:\w+/g),
    // המאפיין נכנס למקומו, ומה שהיה בפסקה נשאר
    para: all(last, /<w:(keepNext|suppressLineNumbers)\/>/g)
  }
}
runCommand('watermark_remove')
{
  const { parts, back } = await save()
  o.wordNoMark = [
    back.decor.mark,
    /WaterMark/.test(parts['word/header1.xml']),
    parts['word/header1.xml'].includes('כותרת של המסמך')
  ]
}
// מסמך בלי כותרות, עם "עמוד ראשון שונה" וכותרות זוגיות: לכל סוג עמוד נוצרת כותרת
const bare = wordFile({ settings: '<w:evenAndOddHeaders/>' })
bare['word/document.xml'] = bare['word/document.xml'].replace(
  '<w:bidi/></w:sectPr>',
  '<w:titlePg/><w:bidi/></w:sectPr>'
)
await openWord(bare)
applyDecor('mark', picture)
applyDecor('lines', { mode: 'section', start: 4, by: 1, dist: 0 })
{
  const { parts, back } = await save()
  o.wordNew = {
    ok: wellFormed(parts),
    refs: (parts['word/document.xml'].match(/<w:headerReference[^>]*w:type="(\w+)"/g) || []).map(
      x => /type="(\w+)/.exec(x)[1]
    ),
    headers: Object.keys(parts).filter(k => /^word\/header/.test(k)).length,
    types: (parts['[Content_Types].xml'].match(/header\+xml|Extension="png"/g) || []).length,
    rels: Object.keys(parts).filter(k => /_rels\/header/.test(k)).length,
    mark: short(back.decor.mark),
    lines: back.decor.lines,
    xml: all(parts['word/document.xml'], /<w:lnNumType[^>]*>/g)
  }
}
// פתיחה כמסמך Word של קובץ בלי רקע ושמירה בלי שינוי – הקובץ זהה
{
  const plain = wordFile({})
  await openWord(plain)
  const { parts } = await save()
  o.wordPlain = [!!docState.meta.settings.decor, Object.keys(plain).every(k => parts[k] === plain[k])]
}
return o
