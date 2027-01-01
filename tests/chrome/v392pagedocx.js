// הדף, המקטעים, מספרי העמודים והכותרות ב־Word: ייצוא, קריאה חזרה של קובץ של רושם, המרה של קובץ ש־Word עצמו כתב, ומצב
// תאימות Word – המידות והשוליים נכתבים, וכל השאר נשאר כמו במקור
const { zipSync, strToU8 } = await import('fflate')
const { zipParts } = await import('ky/src/io/docx/parts.js')
const { app } = await import('ky/src/ctx.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const M = await import('ky/src/doc/model.js')
const F = await import('ky/src/io/fileops.js')
const PL = await import('ky/src/ui/pages/printlayout.js')
const { exportDOCX } = await import('ky/src/io/export/docx.js')
const { readDocx } = await import('ky/src/io/docx/read.js')
const { writeWordDocx } = await import('ky/src/word/wordmode.js')
const { setZones } = await import('ky/src/doc/headers.js')
const { fieldNode } = await import('ky/src/doc/pagefield.js')
const { runCommand } = await import('ky/src/commands.js')
const { applyMarginPreset } = await import('ky/src/ui/dialogs/margins.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const o = {}
const N = S.nodes
const P = t => N.paragraph.create({ id: newId() }, S.text(t))
const section = a => N.section_break.create({ id: newId(), ...a })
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
const wellFormed = parts =>
  Object.entries(parts).every(
    ([, v]) =>
      typeof v !== 'string' || !new DOMParser().parseFromString(v, 'application/xml').querySelector('parsererror')
  )
const short = v => JSON.parse(JSON.stringify(v, (k, x) => (k === 'src' ? x.slice(0, 15) : k === 'id' ? undefined : x)))
// רק מה שנקבע במעבר המקטע
const breaks = doc =>
  doc.children
    .filter(n => n.type.name === 'section_break')
    .map(n => short(Object.fromEntries(Object.entries(n.attrs).filter(([, v]) => v != null))))
const canvas = Object.assign(document.createElement('canvas'), { width: 40, height: 20 })
canvas.getContext('2d').fillRect(0, 0, 20, 20)

// ---------- ייצוא ----------
const own = {
  hfZones: { top: { odd: ['', 'נספח', '{עמוד}'] }, bottom: { odd: ['', '', ''] } },
  hdrDiffOddEven: false,
  hdrFirst: false,
  headerRule: false
}
const doc = N.doc.create(null, [
  N.heading.create({ id: newId(), level: 1 }, S.text('הקדמה')),
  N.paragraph.create({ id: newId() }, [S.text('עמוד '), fieldNode('page'), S.text(' מתוך '), fieldNode('pages')]),
  section({ start: 'odd', pnFmt: 'num', pnStart: 1 }),
  P('גוף'),
  section({ start: 'page', pnFmt: 'num', w: 297, h: 210, top: 30, hf: own }),
  P('טבלה רחבה'),
  section({ start: 'page', pnFmt: 'num', pnHide: true }),
  P('סוף')
])
const meta = PL.applyNewDocLayout(M.newDocMeta('שם "הספר"'))
Object.assign(meta.layout.page, { pageNumFmt: 'roman', pageNumChap: 1, pageNumSep: '.', hdrFirst: true })
meta.layout.body.vAlign = 'center'
meta.settings.props = { author: 'פלוני' }
setZones(meta.layout.page, {
  top: { odd: ['{שם}', '', '{תאריך עברי}\n{פרק}'], first: ['', 'פתיחה', ''] },
  bottom: { odd: ['{מחבר}', 'עמוד {עמוד} מתוך {עמודים}', ''], first: ['', '', ''] },
  looks: { 'top.odd.0': { b: true, i: true, size: 16, color: '#1d4e89' } },
  pics: { 'top.first.1': { src: canvas.toDataURL(), w: 20, h: 10 } }
})
const { blob } = exportDOCX(doc, meta),
  parts = await files(blob),
  xml = parts['word/document.xml'],
  sects = xml.match(/<w:sectPr>.*?<\/w:sectPr>/g)
const tag = (s, name) => (s.match(new RegExp(`<w:${name}\\b[^>]*>`)) || [''])[0].replace(/<w:|\/?>/g, '')
o.export = {
  ok: wellFormed(parts),
  sects: sects.map(s => ['type', 'pgSz', 'pgNumType', 'vAlign', 'titlePg'].map(t => tag(s, t)).join(' · ')),
  top: tag(sects[2], 'pgMar'),
  refs: sects.map(s => (s.match(/rIdHF\d+/g) || []).join()),
  parts: Object.keys(parts).filter(k => /word\/(header|footer|media|_rels\/header)/.test(k)),
  fields: [
    ...new Set(
      Object.values(parts)
        .join('')
        .match(/w:instr=" [A-Z]+[^"]*/g) || []
    )
  ].length,
  creator: parts['docProps/core.xml'].includes('פלוני')
}
// הסדר של Word בתוך מאפייני המקטע
const ORDER =
  'headerReference footerReference footnotePr endnotePr type pgSz pgMar pgNumType cols vAlign titlePg bidi footnoteColumns'.split(
    ' '
  )
o.order = sects.map(s => {
  const root = new DOMParser().parseFromString(
      s.replace('<w:sectPr', '<w:sectPr xmlns:w="urn:w" xmlns:w15="urn:15" xmlns:r="urn:r"'),
      'text/xml'
    ),
    names = [...root.documentElement.children].map(e => e.localName),
    at = names.map(n => ORDER.indexOf(n))
  // כותרות עליונות ותחתונות יכולות לבוא מעורבבות
  return at.every((v, i) => v >= 0 && (!i || Math.max(v, 1) >= Math.max(at[i - 1], 1))) ? 'תקין' : names.join()
})

// ---------- קריאה חזרה של קובץ של רושם ----------
const back = await readDocx(await blob.arrayBuffer()),
  backMeta = F.metaFromDocx('א', back)
o.back = {
  breaks: breaks(back.doc),
  page: JSON.stringify(backMeta.layout.page) === JSON.stringify(meta.layout.page),
  fields: back.doc
    .child(1)
    .children.map(n => (n.isText ? n.text : n.attrs.to.slice(0, 6)))
    .join('')
}
// ואז שוב: אותו קובץ
o.stable =
  JSON.stringify(breaks(back.doc)) ===
  JSON.stringify(breaks((await readDocx(await exportDOCX(back.doc, backMeta).blob.arrayBuffer())).doc))
// הכותרת שונתה ב־Word
{
  const changed = { ...parts }
  changed['word/footer1.xml'] = changed['word/footer1.xml'].replace('מתוך', 'של')
  const m = F.metaFromDocx('א', await readDocx(pack(changed).buffer))
  o.edited = m.layout.page.hfZones.bottom.odd
}

// ---------- אותו קובץ בלי ההגדרות של רושם ----------
{
  const foreign = Object.fromEntries(Object.entries(parts).filter(([k]) => !k.startsWith('customXml/')))
  const r = await readDocx(pack(foreign).buffer),
    m = F.metaFromDocx('א', r, true),
    { w: width, h, hfZones, hdrFirst, hdrDiffOddEven, headerRule, pageNumFmt, pageNumChap, pageNumSep } = m.layout.page
  o.foreign = {
    ...{ size: width + '×' + h, hdrFirst, hdrDiffOddEven, headerRule, pageNumFmt, pageNumChap, pageNumSep },
    ...{ zones: short(hfZones), vAlign: m.layout.body.vAlign, breaks: breaks(r.doc) }
  }
}

// ---------- קובץ כמו ש־Word כותב: שדה מורכב, טאבים מהסגנון, טבלה בכותרת, זוגי ואי־זוגי ----------
const NS =
  'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"'
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/'
const run = (t, props = '') => `<w:r><w:rPr>${props}<w:rtl/></w:rPr><w:t xml:space="preserve">${t}</w:t></w:r>`
const field = instr =>
  `<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> ${instr} </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r>${run('999')}<w:r><w:fldChar w:fldCharType="end"/></w:r>`
const TAB = '<w:r><w:tab/></w:r>'
const para = (inner, props = '<w:bidi/>') => `<w:p><w:pPr>${props}</w:pPr>${inner}</w:p>`
const cellOf = t => `<w:tc><w:tcPr><w:tcW w:w="3000" w:type="dxa"/></w:tcPr>${para(run(t))}</w:tc>`
const wordFile = {
  '[Content_Types].xml': `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`,
  '_rels/.rels': `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}officeDocument" Target="word/document.xml"/></Relationships>`,
  'word/_rels/document.xml.rels': `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${['header1', 'header2', 'footer1', 'header3'].map((f, i) => `<Relationship Id="rId${i + 1}" Type="${REL}${f.slice(0, 6)}" Target="${f}.xml"/>`).join('')}</Relationships>`,
  'word/header1.xml': `${HEAD}<w:hdr ${NS}>${para(run('ימני', '<w:b/><w:bCs/><w:szCs w:val="24"/>') + TAB + run('אמצע', '<w:szCs w:val="24"/>') + TAB + field('PAGE   \\* MERGEFORMAT'))}</w:hdr>`,
  'word/header2.xml': `${HEAD}<w:hdr ${NS}>${para(run('זוגי'), '<w:bidi/><w:jc w:val="center"/>')}</w:hdr>`,
  'word/header3.xml': `${HEAD}<w:hdr ${NS}><w:tbl><w:tblPr><w:bidiVisual/></w:tblPr><w:tr>${cellOf('א')}${cellOf('ב')}${cellOf('ג')}</w:tr></w:tbl>${para('')}</w:hdr>`,
  'word/footer1.xml': `${HEAD}<w:ftr ${NS}>${para(run('left side'), '')}${para(field('DATE \\@ "dd/MM/yyyy"') + field('SAVEDATE \\h') + field('MERGEFIELD x'), '<w:bidi/><w:jc w:val="right"/>')}</w:ftr>`,
  'word/settings.xml': `${HEAD}<w:settings ${NS}><w:evenAndOddHeaders/></w:settings>`,
  'word/document.xml': `${HEAD}<w:document ${NS}><w:body>${para(run('ראשון') + '', '<w:bidi/><w:sectPr><w:headerReference w:type="default" r:id="rId1"/><w:headerReference w:type="even" r:id="rId2"/><w:footerReference w:type="default" r:id="rId3"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/><w:pgNumType w:fmt="lowerRoman"/></w:sectPr>')}${para(run('שני'), '<w:bidi/><w:sectPr><w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/><w:pgNumType w:fmt="decimal" w:start="1"/></w:sectPr>')}${para(run('שלישי'))}<w:sectPr><w:headerReference w:type="default" r:id="rId4"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/><w:vAlign w:val="both"/></w:sectPr></w:body></w:document>`
}
{
  const r = await readDocx(pack(wordFile).buffer),
    m = F.metaFromDocx('א', r, true),
    { hfZones, hfSize, hdrDiffOddEven, pageNumFmt, header, pageNum } = m.layout.page
  o.word = {
    hfZones,
    hfSize,
    hdrDiffOddEven,
    pageNumFmt,
    header,
    pageNum,
    vAlign: m.layout.body.vAlign,
    breaks: breaks(r.doc)
  }
}

// ---------- מצב תאימות Word ----------
{
  const single = { ...wordFile }
  single['word/document.xml'] =
    `${HEAD}<w:document ${NS}><w:body>${para(run('טקסט'))}<w:sectPr w:rsidR="00AB12CD"><w:headerReference w:type="default" r:id="rId1"/><w:pgSz w:w="11906" w:h="16838" w:code="9"/><w:pgMar w:top="1440" w:right="1800" w:bottom="1440" w:left="1800" w:header="708" w:footer="708" w:gutter="0"/><w:pgNumType w:fmt="lowerRoman"/></w:sectPr></w:body></w:document>`
  await F.openFile(new File([pack(single)], 'ו.docx'))
  await w(1500)
  o.mode = !!app.meta.word
  const sectOf = async () => {
    const { bytes } = await writeWordDocx(app.view.state.doc, app.meta, app.tab.wordPkg)
    return (await files(new Blob([bytes])))['word/document.xml'].match(/<w:sectPr.*<\/w:sectPr>/)[0]
  }
  o.untouched = (await sectOf()) === single['word/document.xml'].match(/<w:sectPr.*<\/w:sectPr>/)[0]
  applyMarginPreset('צרים')
  runCommand('orient_landscape')
  o.written = await sectOf()
  o.blocked = ['header_edit', 'pagenum_bottom', 'section_break', 'page_field'].map(id => runCommand(id) || false).join()
  runCommand('page_setup')
  await w(400)
  const d = [...document.querySelectorAll('.dlg')].at(-1)
  o.dialog = [
    d.getAttribute('aria-label'),
    d.querySelectorAll('.ps-scope').length,
    d.querySelectorAll('.ps-checks').length
  ]
  ;[...d.querySelectorAll('.dlg-foot .btn')].at(-1).click()
}
o.errors = app.errors.length
return o
