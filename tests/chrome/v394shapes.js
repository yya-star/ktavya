// צורות, תיבות טקסט, כתב מעוצב ותרשימים בקובץ Word: אובייקטים אמיתיים (wps, chart) עם תמונה לתוכנות ישנות,
// חזרה לרושם בלי אובדן, שינויים שנעשו ב־Word, צורות ש־Word עצמו כתב, ומה שנשאר תמונה או טקסט
const { app } = await import('ky/src/ctx.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const { exportDOCX } = await import('ky/src/io/export.js')
const { prepareImages } = await import('ky/src/io/export/pictureraster.js')
const { docxRoundTrip } = await import('ky/src/io/export/roundtrip.js')
const { docxRisks } = await import('ky/src/io/export/docxwarn.js')
const { readDocx, zipParts } = await import('ky/src/io/docx.js')
const { newObject } = await import('ky/src/objects/model.js')
const { objectAttrs } = await import('ky/src/objects/node.js')
const { SHAPES } = await import('ky/src/objects/geometry.js')
const { zipSync, strToU8 } = await import('fflate')
const strFromU8 = bytes => new TextDecoder().decode(bytes)
/** כל חלקי הקובץ, לפי שם */
const unzip = async bytes => {
  const read = zipParts(bytes.slice().buffer),
    out = {}
  for (const name of read.names()) out[name] = await read(name, true)
  return out
}
const o = {}
const w = ms => new Promise(r => setTimeout(r, ms))
await app.file.newDoc('plain')
await w(400)
const text = 'המחבר כותב במחברת קטע לדוגמה ובשוליים מצרף הערה קצרה המבהירה את סדר הדברים. '
const P = (t = text, a = {}) => S.nodes.paragraph.create({ id: newId(), ...a }, S.text(t))
const make = async (kind, more = {}, a = {}) =>
  S.nodes.image.create({ id: newId(), ...(await objectAttrs(newObject(kind, more), app.meta, a)), ...a })
const docOf = nodes => S.nodes.doc.createChecked(null, nodes)
const write = async (doc, meta = app.meta) => {
  await prepareImages(doc)
  return new Uint8Array(await exportDOCX(doc, meta).blob.arrayBuffer())
}
const images = doc => {
  const out = []
  doc.descendants(n => void (n.type.name === 'image' && out.push(n)))
  return out
}

const differs = (a, b) =>
  images(a).flatMap((n, i) =>
    Object.keys(n.attrs)
      .filter(k => k !== 'id' && JSON.stringify(n.attrs[k]) !== JSON.stringify(images(b)[i]?.attrs[k]))
      .map(k => [i, n.attrs.shape.kind, k])
  )
const kinds = doc => doc.content.content.map(n => n.type.name[0]).join('')
/** שינוי בקובץ, כמו ש־Word היה שומר אותו */
const edited = async (bytes, change, part = 'word/document.xml') => {
  const files = await unzip(bytes)
  files[part] = strToU8(change(strFromU8(files[part])))
  return zipSync(files).buffer
}

// ---- כל הצורות, הכתב המעוצב והתרשימים, הלוך וחזור ----
const all = [P()]
let i = 0
for (const type of Object.keys(SHAPES)) {
  const look = { type, dash: ['solid', 'dash', 'dot'][i % 3], sw: 1 + (i % 3), shadow: i % 4 === 0 }
  all.push(
    await make('shape', { ...look, text: SHAPES[type].open ? '' : 'שלום Word 12', stroke: i % 5 ? '#2f5597' : '' })
  )
  i++
}
for (const art of ['plain', 'outline', 'hollow', 'shadow', 'block', 'double'])
  all.push(await make('art', { art, text: 'ספר הזכרון' }))
for (const warp of ['up', 'down', 'wave']) all.push(await make('art', { warp, text: 'ספר הזכרון' }))
for (const chart of ['bar', 'line', 'pie']) all.push(await make('chart', { chart, gray: chart === 'line' }))
all.push(P())
const full = docOf(all),
  file = await write(full),
  parts = await unzip(file),
  xml = strFromU8(parts['word/document.xml']),
  back = (await readDocx(file.buffer)).doc
const parsed = new DOMParser().parseFromString(xml, 'application/xml')
o.wellFormed = !parsed.querySelector('parsererror')
o.native = [
  (xml.match(/<mc:Choice Requires="wps">/g) || []).length,
  (xml.match(/<mc:Fallback><w:drawing>/g) || []).length,
  (xml.match(/<c:chart /g) || []).length,
  /mc:Ignorable="[^"]*w14/.test(xml)
]
o.prefix = [...parsed.getElementsByTagName('mc:Choice')].every(c =>
  /wordprocessingShape$/.test(c.lookupNamespaceURI('wps') || '')
)
o.presets = [...new Set([...xml.matchAll(/<a:prstGeom prst="(\w+)"/g)].map(m => m[1]))].join(' ')
o.warps = [...xml.matchAll(/prstTxWarp prst="(\w+)"/g)].map(m => m[1])
o.allBack = [differs(full, back), kinds(full) === kinds(back)]
o.package = Object.keys(parts)
  .filter(n => /chart|embed/.test(n))
  .sort()
const book = await unzip(parts['word/embeddings/Microsoft_Excel_Sheet1.xlsx'])
o.sheet = strFromU8(book['xl/worksheets/sheet1.xml'])
  .match(/<row r="[12]">.*?<\/row>/g)
  .map(r => r.replace(/<[^>]+>/g, '|').replace(/\|+/g, '|'))
const chart1 = strFromU8(parts['word/charts/chart1.xml'])
o.chart = [
  /<c:barDir val="col"\/>/.test(chart1),
  /<c:orientation val="maxMin"\/>/.test(chart1),
  [...chart1.matchAll(/<c:v>([^<]*)<\/c:v>/g)]
    .slice(0, 9)
    .map(m => m[1])
    .join(' ')
]

// ---- הטקסט בצורה: כיוון, יישור ועיצוב; מקום, סיבוב, כיתוב וטקסט חלופי ----
const placed = docOf([
  P(),
  await make(
    'text',
    { text: 'שורה ראשונה\n\nEnglish line', align: 'right', bold: true, color: '#aa0000', size: 14 },
    { wrap: 'around', align: 'left', caption: 'כיתוב צף', gap: 6 }
  ),
  P(),
  await make('shape', { type: 'arrowR', text: 'מסובב' }, { rot: 30, align: 'right', alt: 'חץ לדוגמה' }),
  await make('shape', { type: 'arrow' }, { rot: 45, flipH: true, align: 'left' }),
  await make('shape', { type: 'star', text: '' }, { flipV: true, anchor: 'top' }),
  P()
])
const second = await write(placed),
  px = strFromU8((await unzip(second))['word/document.xml'])
o.placed = [differs(placed, (await readDocx(second.buffer)).doc), kinds((await readDocx(second.buffer)).doc)]
o.rows = [...px.matchAll(/<w:txbxContent>(.*?)<\/w:txbxContent>/g)][0][1]
  .split('</w:p>')
  .slice(0, 3)
  .map(p => [
    /<w:bidi\/>/.test(p),
    /<w:jc w:val="(\w+)"/.exec(p)[1],
    /<w:t[^>]*>([^<]*)/.exec(p)?.[1] || '',
    /<w:b\/><w:bCs\/><w:color w:val="AA0000"\/><w:sz w:val="28"/.test(p)
  ])
o.turned = [...px.matchAll(/<a:xfrm( [^>]+)>/g)].map(m => m[1].trim())
// ציור שהוקטן עם הטור: גם האותיות והקו קטנים ב־Word באותו יחס
const wide = placed.child(1),
  small = docOf([P(), wide.type.create({ ...wide.attrs, wrap: 'none', gap: null, width: wide.attrs.width / 2 }), P()]),
  smallFile = await write(small)
o.small = [
  /<w:color w:val="AA0000"\/><w:sz w:val="(\d+)"/.exec(strFromU8((await unzip(smallFile))['word/document.xml']))[1],
  differs(small, (await readDocx(smallFile.buffer)).doc)
]

// ---- שינוי שנעשה ב־Word גובר, ומה שלא השתנה נשאר ----
const only = docOf([P(), await make('shape', { type: 'round', text: 'לפני', pad: 3, dash: 'dash' }), P()]),
  one = await write(only)
const after = async change => images((await readDocx(await edited(one, change))).doc)[0]
const e1 = await after(x =>
  x
    .replace('>לפני<', '>אחרי<')
    .replace('<a:srgbClr val="DCEAF7"/>', '<a:srgbClr val="FFEE00"/>')
    .replace('prst="roundRect"', 'prst="ellipse"')
)
o.changed = [e1.attrs.shape.text, e1.attrs.shape.fill, e1.attrs.shape.type, e1.attrs.shape.pad, e1.attrs.shape.dash]
o.sameSize = e1.attrs.width === only.child(1).attrs.width
const e2 = await after(x => x.replace(/(<a:ext cx=")(\d+)/, (_, a, n) => a + +n * 2))
o.wider = [Math.round(e2.attrs.shape.w), Math.round(e2.attrs.width / only.child(1).attrs.width)]
// חלק מהטקסט הודגש: הצורה נשארת צורה
const e3 = await after(x =>
  x.replace(
    /(<w:txbxContent>.*?)(<w:r>)(.*?<\/w:r>)/,
    (_, a, r, rest) => a + r + rest + r + '<w:rPr><w:b/><w:bCs/></w:rPr><w:t>!</w:t></w:r>'
  )
)
o.mixedOwn = [e3.attrs.shape.text, e3.attrs.shape.bold]
// גופן שהוחלף בייצוא לגופן של Word חוזר לגופן של רושם
await prepareImages(only)
const mapped = await exportDOCX(only, app.meta, { mapFonts: true }).blob.arrayBuffer()
o.mapped = [
  /<w:txbxContent>.*?w:cs="([^"]+)"/.exec(strFromU8((await unzip(new Uint8Array(mapped)))['word/document.xml']))[1],
  differs(only, (await readDocx(mapped)).doc)
]
// תרשים: מספר ששונה
const charted = docOf([P(), await make('chart'), P()]),
  chartFile = await edited(
    await write(charted),
    x => x.replace('<c:v>19</c:v>', '<c:v>25</c:v>'),
    'word/charts/chart1.xml'
  ),
  chartBack = images((await readDocx(chartFile)).doc)[0].attrs
o.chartEdit = [
  chartBack.shape.series[0].values,
  chartBack.shape.labels.length,
  chartBack.width === charted.child(1).attrs.width
]
// סוג תרשים שאין ברושם: ההגדרה השמורה נשארת
const stacked = await edited(await write(charted), x => x.replace('"clustered"', '"stacked"'), 'word/charts/chart1.xml')
o.chartKept = differs(charted, (await readDocx(stacked)).doc)

// ---- מעקב שינויים, מקטע וטורים ליד צורה ----
const tc = { ins: { author: 'א', date: '2026-01-01T00:00:00Z' } }
const boxed = await make('text', { text: 'בתוך\nהתיבה' }),
  tracked = docOf([
    P(),
    S.nodes.image.create({ ...boxed.attrs, id: newId(), tc }),
    S.nodes.section_break.create({ id: newId(), start: 'page' }),
    P(),
    S.nodes.image.create({ ...boxed.attrs, id: newId() }),
    P('טורים. ' + text, { cols: 2 }),
    P()
  ]),
  trackFile = await write(tracked),
  tx = new DOMParser().parseFromString(strFromU8((await unzip(trackFile))['word/document.xml']), 'application/xml'),
  inside = [...tx.getElementsByTagName('w:txbxContent')]
o.nested = [
  !tx.querySelector('parsererror'),
  inside.length,
  inside.some(b => b.getElementsByTagName('w:sectPr').length || b.getElementsByTagName('w:ins').length),
  tx.getElementsByTagName('w:sectPr').length
]
const tb = (await readDocx(trackFile.buffer)).doc
// צורה עטופה שנוספה במעקב
const floated = docOf([S.nodes.image.create({ ...boxed.attrs, id: newId(), wrap: 'around', align: 'left', tc }), P()]),
  floatBack = (await readDocx((await write(floated)).buffer)).doc
o.floatTracked = [kinds(floatBack), !!images(floatBack)[0].attrs.tc?.ins, differs(floated, floatBack)]
o.trackedBack = [kinds(tb), !!images(tb)[0].attrs.tc?.ins, !!images(tb)[1].attrs.tc, differs(tracked, tb)]

// ---- מה שנשאר תמונה: תיקוני תמונה על צורה ----
const toned = docOf([P(), await make('shape', { type: 'star' }, { tone: 'gray', line: 'solid' }), P()]),
  tonedFile = await write(toned),
  tone = strFromU8((await unzip(tonedFile))['word/document.xml'])
o.picture = [
  /wps:wsp/.test(tone),
  /<pic:pic/.test(tone),
  images((await readDocx(tonedFile.buffer)).doc)[0].attrs.shape.type
]
o.risk =
  docxRisks(toned, app.meta).filter(x => /תמונה/.test(x)).length +
  '/' +
  docxRisks(only, app.meta).filter(x => /תמונה/.test(x)).length

// בדיקת החזרה של חלון הייצוא לא מוצאת הבדל
o.roundTrip = await docxRoundTrip(full, app.meta, {})

// ---- קובץ ש־Word עצמו כתב ----
const R = (t, props = '') => `<w:r><w:rPr>${props}<w:rtl/></w:rPr><w:t xml:space="preserve">${t}</w:t></w:r>`
const para = (inner, props = '<w:bidi/>') => `<w:p><w:pPr>${props}</w:pPr>${inner}</w:p>`
const THEMED = `<wps:style><a:lnRef idx="2"><a:schemeClr val="accent1"><a:shade val="50000"/></a:schemeClr></a:lnRef><a:fillRef idx="1"><a:schemeClr val="accent1"/></a:fillRef><a:effectRef idx="0"><a:schemeClr val="accent1"/></a:effectRef><a:fontRef idx="minor"><a:schemeClr val="lt1"/></a:fontRef></wps:style>`
const BODY = '<wps:bodyPr lIns="91440" tIns="45720" rIns="91440" bIns="45720" anchor="ctr"><a:noAutofit/></wps:bodyPr>'
const LINED =
  '<a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:ln w="9525"><a:solidFill><a:srgbClr val="000000"/></a:solidFill></a:ln>'
const wsp = (
  prst,
  { cx = 1800000, cy = 900000, turn = '', look = '', style = '', words = '', body = BODY, box = '' }
) =>
  `<wps:wsp><wps:cNvSpPr${box}/><wps:spPr><a:xfrm${turn}><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="${prst}"><a:avLst/></a:prstGeom>${look}</wps:spPr>${style}${words ? `<wps:txbx><w:txbxContent>${words}</w:txbxContent></wps:txbx>` : ''}${body}</wps:wsp>`
const float = (x, wrap, inner, cx = 1800000) =>
  `<w:r><mc:AlternateContent><mc:Choice Requires="wps"><w:drawing><wp:anchor distL="114300" distR="114300"><wp:positionH relativeFrom="column"><wp:posOffset>${x}</wp:posOffset></wp:positionH><wp:positionV relativeFrom="paragraph"><wp:posOffset>0</wp:posOffset></wp:positionV><wp:extent cx="${cx}" cy="900000"/><wp:${wrap}/><wp:docPr id="1" name="צורה 1"/><a:graphic><a:graphicData uri="http://schemas.microsoft.com/office/word/2010/wordprocessingShape">${inner}</a:graphicData></a:graphic></wp:anchor></w:drawing></mc:Choice><mc:Fallback><w:pict><v:rect xmlns:v="urn:schemas-microsoft-com:vml"/></w:pict></mc:Fallback></mc:AlternateContent></w:r>`
const NS =
  'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape" xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml"'
const wordFile = body =>
  zipSync({
    '[Content_Types].xml': strToU8('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>'),
    'word/styles.xml': strToU8(
      `<w:styles ${NS}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:cs="David"/><w:sz w:val="22"/><w:szCs w:val="24"/></w:rPr></w:rPrDefault></w:docDefaults></w:styles>`
    ),
    'word/document.xml': strToU8(
      `<w:document ${NS}><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1800" w:bottom="1440" w:left="1800"/></w:sectPr></w:body></w:document>`
    )
  }).buffer
const foreign = async body => {
  const got = (await readDocx(wordFile(body))).doc
  return got.content.content.map(n => {
    if (n.type.name !== 'image') return n.textContent
    const { shape: s, align, wrap, rot } = n.attrs
    return [s.kind, s.type || s.art, s.text, s.fill, s.stroke, s.color, s.size, s.font, s.align, align, wrap, rot]
  })
}
o.themed = await foreign(
  para(R('לפני ') + float(0, 'wrapSquare', wsp('roundRect', { style: THEMED, words: para(R('בפנים')) })) + R('ואחרי'))
)
o.textBox = await foreign(
  para(
    float(
      3400000,
      'wrapSquare',
      wsp('rect', { look: LINED, box: ' txBox="1"', words: para(R('ראשונה')) + para(R('שנייה')) })
    ) + R('גוף')
  )
)
o.connector = await foreign(
  para(
    float(
      1700000,
      'wrapNone',
      wsp('straightConnector1', {
        turn: ' flipV="1"',
        look: '<a:ln w="12700"><a:solidFill><a:srgbClr val="FF0000"/></a:solidFill><a:tailEnd type="triangle"/></a:ln>',
        body: '<wps:bodyPr/>'
      })
    ) + R('גוף')
  )
)
// טקסט בעיצוב מעורב, צורה שאין ברושם, וצורה בתוך תא: כמו קודם
o.mixed = await foreign(
  para(
    float(0, 'wrapSquare', wsp('rect', { look: LINED, words: para(R('רגיל ') + R('מודגש', '<w:b/><w:bCs/>')) })) +
      R(' גוף')
  )
)
o.unknown = await foreign(para(float(0, 'wrapNone', wsp('cloud', { style: THEMED })) + R(' גוף')))
o.inCell = await foreign(
  `<w:tbl><w:tblPr/><w:tblGrid><w:gridCol w:w="4000"/></w:tblGrid><w:tr><w:tc><w:tcPr><w:tcW w:w="4000" w:type="dxa"/></w:tcPr>${para(float(0, 'wrapSquare', wsp('rect', { look: LINED, words: para(R('בתיבה ')) })) + R('בתא'))}</w:tc></w:tr></w:tbl>` +
    para(R('סוף'))
)
// תיבה גבוהה מהעמוד לא הופכת לצורה: הטקסט שלה נשאר בחיבור
const lengthy = await foreign(
  para(float(0, 'wrapSquare', wsp('rect', { look: LINED, words: para(R(text.repeat(40))) })) + R('גוף'))
)
o.tooLong = [lengthy.length, typeof lengthy[0] === 'string' && lengthy[0].length > 3000]
// טקסט ארוך ממה שצורה מכילה נשאר שלם בחיבור, גם כשהתיבה קטנה מהעמוד
const TINY = '<w:sz w:val="12"/><w:szCs w:val="12"/>',
  huge = await foreign(
    para(
      float(
        0,
        'wrapSquare',
        wsp('rect', { cx: 5270000, cy: 8000000, look: LINED, words: para(R(text.repeat(75), TINY)) })
      )
    )
  )
o.notCut = [huge.length, huge[0].length === text.repeat(75).length]
// טקסט מאונך, סימן מיוחד, רקע שמאחורי הטקסט וקו בלי אורך: כמו קודם
const inside1 = words => para(float(0, 'wrapSquare', wsp('rect', { look: LINED, ...words })) + R('גוף'))
o.vertical = await foreign(inside1({ words: para(R('מאונך ')), body: '<wps:bodyPr vert="vert270"/>' }))
o.symbol = await foreign(inside1({ words: para(R('סימן ') + '<w:r><w:sym w:font="Symbol" w:char="2713"/></w:r>') }))
const behind = float(0, 'wrapNone', wsp('rect', { look: LINED })).replace('<wp:anchor', '<wp:anchor behindDoc="1"')
o.behind = await foreign(para(behind + R(' גוף')))
o.noLength = await foreign(para(float(0, 'wrapNone', wsp('line', { cx: 0, cy: 0, look: LINED })) + R(' גוף')))

// ---- צורה שהטקסט עוטף אותה, ואחריה טבלה, מעבר או תמונה: המקום נשמר ----
const cell = t => S.nodes.table_cell.create(null, [P(t)]),
  table = () => S.nodes.table.create({}, [S.nodes.table_row.create(null, [cell('ב'), cell('ג')])]),
  wrapped = async (more = {}) => make('shape', { type: 'rect', text: 'א' }, { wrap: 'around', align: 'left', ...more }),
  mixed = docOf([
    ...[await wrapped(), table(), P()],
    ...[await wrapped({ tc }), S.nodes.page_break.create({ id: newId() }), P()],
    ...[await wrapped(), S.nodes.section_break.create({ id: newId(), start: 'page' }), P()],
    ...[await wrapped({ rot: 20 }), await make('chart'), P()]
  ]),
  mixedFile = await write(mixed),
  mixedBack = (await readDocx(mixedFile.buffer)).doc
o.keptPlace = [kinds(mixed), kinds(mixedBack), differs(mixed, mixedBack), mixed.textContent === mixedBack.textContent]
// צורה שהועברה ב־Word לתוך תא לא הולכת לאיבוד
const moved = await edited(await write(docOf([P(), await make('shape', { text: 'זז' }), table(), P()])), x => {
  const at = x.indexOf('<w:r><mc:AlternateContent'),
    end = x.indexOf('</mc:AlternateContent></w:r>') + '</mc:AlternateContent></w:r>'.length,
    run = x.slice(at, end),
    rest = x.slice(0, at) + x.slice(end),
    into = rest.indexOf('</w:pPr>', rest.indexOf('<w:tc>')) + '</w:pPr>'.length
  return rest.slice(0, into) + run + rest.slice(into)
})
const inText = doc => {
  const out = []
  doc.descendants((n, pos, parent) => {
    if (n.type.name === 'inline_image') out.push([parent.type.name, n])
  })
  return out
}
o.inCellOwn = inText((await readDocx(moved)).doc).map(([, n]) => n.attrs.shape?.text)
// צורה ותרשים בתוך שורה ובתא: חוזרים באותו מקום ובאותו רוחב
const { inlinePictureAttrs } = await import('ky/src/doc/inlinepicture.js')
const inLine = async (kind, shape, more) =>
    S.nodes.inline_image.create(inlinePictureAttrs({ ...(await make(kind, shape)).attrs, ...more })),
  lineDoc = docOf([
    S.nodes.paragraph.create({ id: newId() }, [
      S.text('לפני '),
      await inLine('shape', { text: 'א' }, { w: 31.5, rot: 20 }),
      S.text(' אחרי')
    ]),
    S.nodes.table.create({}, [
      S.nodes.table_row.create(null, [
        S.nodes.table_cell.create(null, [
          S.nodes.paragraph.create({ id: newId() }, [await inLine('chart', undefined, { w: 40 })])
        ]),
        cell('ב')
      ])
    ]),
    P()
  ]),
  lineBack = (await readDocx((await write(lineDoc)).buffer)).doc,
  facts = doc => inText(doc).map(([at, n]) => [at, n.attrs.shape.kind, n.attrs.w, n.attrs.rot, n.attrs.shape.w])
o.inLine = [facts(lineDoc), JSON.stringify(facts(lineBack)) === JSON.stringify(facts(lineDoc)), facts(lineBack)]
// הטקסט שונה ב־Word: הטקסט הישן לא נשאר כטקסט חלופי
o.alt = [e1.attrs.alt, (await after(x => x.replace(/descr="[^"]*"/, 'descr="תיאור"'))).attrs.alt]
return o
