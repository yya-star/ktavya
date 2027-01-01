// תמונות EMF, ‏WMF ו־TIFF במסמך Word: מצוירות לפי הרשומות, גם בכותרת העמוד; אחרי עריכה המסמך מפנה עדיין לקובץ המקורי,
// שנשאר באותם בתים; ותמונה שאין לה תמיכה נשארת ציון בטקסט, עם הודעה
const { zipSync, strToU8 } = await import('fflate')
const { readablePicture } = await import('ky/src/io/pictures/readable.js')
const { readDocx, zipParts } = await import('ky/src/io/docx.js')
const { writeWordDocx } = await import('ky/src/word/wordmode.js')
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')
const wait = ms => new Promise(r => setTimeout(r, ms))

const gzip = async bytes =>
  new Uint8Array(
    await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()
  )
const unzip = async bytes => {
  const read = zipParts(bytes.slice().buffer),
    all = {}
  for (const name of read.names()) all[name] = (await read(name, true)).slice()
  return all
}
const le = (size, ...n) => {
  const v = new DataView(new ArrayBuffer(size * n.length))
  n.forEach((x, i) => (size === 2 ? v.setInt16(i * 2, x, true) : v.setInt32(i * 4, x, true)))
  return [...new Uint8Array(v.buffer)]
}
const i32 = (...n) => le(4, ...n),
  i16 = (...n) => le(2, ...n)
const RED = 0x0000ff,
  GREEN = 0x00ff00,
  BLUE = 0xff0000

// ---------- קבצים לבדיקה: 100×100 יחידות, 25.4 מ"מ
const emfRecord = (type, ...data) => [...i32(type, 8 + data.length), ...data]
function emf(...records) {
  const body = [...records.flat(), ...emfRecord(14, ...i32(0, 0, 20))],
    head = [
      ...[...i32(1, 88, 0, 0, 99, 99, 0, 0, 2540, 2540, 0x464d4520, 0x10000, 88 + body.length, records.length + 2)],
      ...[...i16(8, 0), ...i32(0, 0, 0, 1000, 1000, 254, 254)]
    ]
  return new Uint8Array([...head, ...body])
}
const brush = (id, color) => [...emfRecord(39, ...i32(id, 0, color, 0)), ...emfRecord(37, ...i32(id))]
const noPen = emfRecord(37, ...i32(0x80000008 | 0))
const box = (...b) => emfRecord(43, ...i32(...b))
// שתי שורות של שני פיקסלים: למטה אדום וירוק, למעלה כחול ולבן
const dib = [
  ...i32(40, 2, 2),
  ...i16(1, 24),
  ...i32(0, 16, 0, 0, 0, 0),
  ...[0, 0, 255, 0, 255, 0, 0, 0, 255, 0, 0, 255, 255, 255, 0, 0]
]
const stretched = (to, rop = 0xcc0020) =>
  emfRecord(81, ...i32(0, 0, 0, 0, to[0], to[1], 0, 0, 2, 2, 80, 40, 120, 16, 0, rop, to[2], to[3]), ...dib)
const glyphs = emfRecord(84, ...i32(0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 76, 0x10, 0, 0, 0, 0, 0), ...i16(36, 0))
const right = emf(noPen, brush(1, RED), box(50, 0, 100, 100))

const wmfRecord = (type, ...words) => [...i32(3 + words.length), ...i16(type, ...words)]
function wmf(...records) {
  const body = [...records.flat(), ...wmfRecord(0)]
  const place = [...i32(0x9ac6cdd7 | 0), ...i16(0, 0, 0, 1000, 1000, 1000), ...i32(0), ...i16(0)]
  return new Uint8Array([
    ...place,
    ...i16(1, 9, 0x300),
    ...i32(9 + body.length / 2),
    ...i16(2),
    ...i32(20),
    ...i16(0),
    ...body
  ])
}
const words = n => [n & 0xffff, n >> 16]
const wmfRight = wmf(
  ...[wmfRecord(0x20b, 0, 0), wmfRecord(0x20c, 1000, 1000)],
  ...[
    wmfRecord(0x2fa, 5, 0, 0, 0, 0),
    wmfRecord(0x12d, 0),
    wmfRecord(0x2fc, 0, ...words(BLUE), 0),
    wmfRecord(0x12d, 1)
  ],
  wmfRecord(0x41b, 1000, 1000, 0, 500)
)
/** RGB בלי דחיסה, 20×20: חצי כחול וחצי אדום */
function tiff() {
  const pixels = Array.from({ length: 400 }, (_, i) => (i % 20 < 10 ? [0, 0, 255] : [255, 0, 0])).flat(),
    tag = (id, type, count, value) => [...i16(id, type), ...i32(count, value)]
  const tags = [
    ...[tag(256, 3, 1, 20), tag(257, 3, 1, 20), tag(258, 3, 3, 8), tag(259, 3, 1, 1), tag(262, 3, 1, 2)],
    ...[tag(273, 4, 1, 200), tag(277, 3, 1, 3), tag(278, 3, 1, 20), tag(279, 4, 1, 1200)]
  ]
  // שלושת העומקים לפני הפיקסלים
  tags[2] = tag(258, 3, 3, 190)
  const head = [0x49, 0x49, 42, 0, ...i32(8), ...i16(tags.length), ...tags.flat(), ...i32(0)]
  return new Uint8Array([...head, ...Array(190 - head.length).fill(0), ...i16(8, 8, 8), ...Array(4).fill(0), ...pixels])
}

/** הצבע באחוזים מהרוחב ומהגובה; '-' שקוף */
async function colors(src, ...at) {
  const img = new Image()
  img.src = src
  await img.decode()
  const c = document.createElement('canvas')
  c.width = img.width
  c.height = img.height
  const ctx = c.getContext('2d')
  ctx.drawImage(img, 0, 0)
  return at.map(([x, y]) => {
    const [r, g, b, a] = ctx.getImageData((c.width * x) / 100, (c.height * y) / 100, 1, 1).data
    return a < 128 ? '-' : [r, g, b].map(n => (n > 200 ? 1 : n < 55 ? 0 : '?')).join('')
  })
}
const draw = async (file, ...at) => {
  const got = await readablePicture(file)
  return got && { colors: await colors(got.src, ...at), ...(got.partial ? { partial: true } : {}) }
}

const quarters = [
  [25, 25],
  [75, 25],
  [25, 75],
  [75, 75]
]
const halves = [
  [25, 50],
  [75, 50]
]
const out = {}
out.emf = {
  rect: await draw(right, ...halves),
  zipped: await draw(await gzip(right), ...halves),
  picture: await draw(emf(stretched([0, 0, 100, 100])), ...quarters),
  // מסכה של AND ואחריה תמונה של XOR
  mask: await draw(emf(noPen, brush(1, GREEN), box(0, 0, 100, 100), stretched([0, 0, 50, 100], 0x8800c6)), ...quarters),
  // המטריצה מזיזה, השמירה מחזירה, ואזור החיתוך חוסם את השאר
  state: await draw(
    emf(
      ...[noPen, brush(1, RED), emfRecord(33), emfRecord(30, ...i32(0, 0, 100, 50))],
      ...[emfRecord(35, ...new Uint8Array(new Float32Array([1, 0, 0, 1, 50, 0]).buffer)), box(0, 0, 50, 100)],
      ...[emfRecord(34, ...i32(-1)), brush(2, GREEN), box(0, 50, 50, 100)]
    ),
    ...quarters
  ),
  // מילימטרים, והציר עולה כלפי מעלה: 12.7 על 12.7 מ"מ מעל קו האמצע
  metric: await draw(
    emf(noPen, brush(1, BLUE), emfRecord(17, ...i32(2)), emfRecord(12, ...i32(0, 50)), box(0, 127, 127, 0)),
    ...quarters
  ),
  path: await draw(
    emf(
      ...[
        brush(1, RED),
        emfRecord(59),
        emfRecord(27, ...i32(0, 0)),
        emfRecord(54, ...i32(100, 0)),
        emfRecord(54, ...i32(100, 100))
      ],
      ...[emfRecord(61), emfRecord(60), emfRecord(62, ...i32(0, 0, 0, 0))]
    ),
    [80, 20],
    [20, 80]
  ),
  ellipse: await draw(emf(noPen, brush(1, RED), emfRecord(42, ...i32(0, 0, 100, 100))), [50, 50], [3, 3]),
  partial: await draw(emf(noPen, brush(1, RED), box(50, 0, 100, 100), glyphs), ...halves),
  glyphsOnly: await draw(emf(glyphs)),
  broken: await draw(right.slice(0, 200)).catch(e => 'error')
}
out.wmf = await draw(wmfRight, ...halves)
out.tiff = await draw(tiff(), ...halves)

// ---------- מסמך
const files = { 'a.emf': right, 'b.wmf': wmfRight, 'c.tif': tiff(), 'd.emf': emf(glyphs) }
const NS =
  'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"'
const drawing = (rid, n) =>
  `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="914400" cy="914400"/><wp:docPr id="${n}" name="Picture ${n}"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${n}" name="p"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="914400" cy="914400"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`
const para = (...runs) => `<w:p>${runs.join('')}</w:p>`,
  t = text => `<w:r><w:t xml:space="preserve">${text}</w:t></w:r>`
const rels = list =>
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list
    .map(
      ([id, type, target]) =>
        `<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${type}" Target="${target}"/>`
    )
    .join('')}</Relationships>`
const source = zipSync({
  '[Content_Types].xml': strToU8(
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="emf" ContentType="image/x-emf"/><Default Extension="wmf" ContentType="image/x-wmf"/><Default Extension="tif" ContentType="image/tiff"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/></Types>`
  ),
  '_rels/.rels': strToU8(rels([['rId1', 'officeDocument', 'word/document.xml']])),
  'word/_rels/document.xml.rels': strToU8(
    rels([
      ...[...Object.keys(files)].map((f, i) => ['rId' + (i + 1), 'image', 'media/' + f]),
      ['rId8', 'styles', 'styles.xml'],
      ['rId9', 'header', 'header1.xml']
    ])
  ),
  'word/_rels/header1.xml.rels': strToU8(rels([['rId1', 'image', 'media/a.emf']])),
  'word/header1.xml': strToU8(`<w:hdr ${NS}>${para(drawing('rId1', 20), t('כותרת'))}</w:hdr>`),
  'word/styles.xml': strToU8(
    `<w:styles ${NS}><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style></w:styles>`
  ),
  'word/document.xml': strToU8(
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${NS}><w:body>${para(t('ענן'))}${para(drawing('rId1', 1))}${para(t('קשת '), drawing('rId2', 2), t(' גשם'))}${para(drawing('rId3', 3))}${para(t('רוח '), drawing('rId4', 4))}<w:sectPr><w:headerReference w:type="default" r:id="rId9"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="700" w:footer="700" w:gutter="0"/></w:sectPr></w:body></w:document>`
  ),
  ...Object.fromEntries(Object.entries(files).map(([f, b]) => ['word/media/' + f, b]))
})
const pictures = doc => {
  const found = []
  doc.descendants(n => {
    if (n.attrs.src) found.push([n.type.name, n.attrs.src])
  })
  return Promise.all(found.map(async ([type, src]) => [type, ...(await colors(src, ...halves))].join(' ')))
}

const read = await readDocx(source.slice().buffer)
const pics = Object.values(read.heads?.hfZones?.pics || {})
out.imported = {
  pictures: await pictures(read.doc),
  text: read.doc.textContent,
  header: await Promise.all(pics.map(p => colors(p.src, ...halves))),
  warnings: read.warnings
}

await F.openFile(new File([source], 'תמונות.docx'))
await wait(800)
const v = app.view
out.word = { on: !!app.meta.word, pictures: await pictures(v.state.doc), text: v.state.doc.textContent }
const save = async () => unzip((await writeWordDocx(v.state.doc, app.meta, app.tab.wordPkg)).bytes)
const same = (a, b) => a?.length === b?.length && a.every((x, i) => x === b[i])
const before = await unzip(source)
const check = parts => ({
  changed: [...new Set([...Object.keys(before), ...Object.keys(parts)])].filter(k => !same(before[k], parts[k])),
  rids: [...new TextDecoder().decode(parts['word/document.xml']).matchAll(/r:embed="(\w+)"/g)].map(m => m[1])
})
out.unedited = check(await save())
// כיתוב וגודל לשתי התמונות שעומדות לבד, ומילה ליד התמונה שבשורה
const alone = []
v.state.doc.forEach((n, pos) => n.type.name === 'image' && alone.push(pos))
const tr = v.state.tr
for (const pos of alone) tr.setNodeMarkup(pos, null, { ...tr.doc.nodeAt(pos).attrs, width: 50, caption: 'שלג' })
v.dispatch(tr)
v.dispatch(v.state.tr.insertText('ברק ', 1))
const edited = await save()
out.edited = check(edited)
return out
