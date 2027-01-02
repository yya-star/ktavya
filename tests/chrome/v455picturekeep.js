// עריכת תמונה במסמך Word פתוח: רק מה שנבחר משתנה בציור שבקובץ. הקישור, הכותרת, האפקטים, הציור הווקטורי, הסימניה והרווח של
// הפסקה, והמקום של ציור צף נשארים, גם כשהעורך אינו מכיר אותם
const { zipSync, strToU8 } = await import('fflate')
const { NodeSelection } = await import('prosemirror-state')
const { undo } = await import('prosemirror-history')
const { zipParts } = await import('ky/src/io/docx.js')
const { writeWordDocx } = await import('ky/src/word/wordmode.js')
const { runCommand } = await import('ky/src/commands.js')
const { changePicture } = await import('ky/src/editor/pictureplace.js')
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')
const wait = ms => new Promise(r => setTimeout(r, ms))

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
  OFFICE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
  PACKAGE = 'http://schemas.openxmlformats.org/package/2006/',
  DRAW = 'http://schemas.openxmlformats.org/drawingml/2006/'
const canvas = Object.assign(document.createElement('canvas'), { width: 60, height: 40 })
canvas.getContext('2d').fillRect(0, 0, 60, 40)
const png = Uint8Array.from(atob(canvas.toDataURL('image/png').split(',')[1]), c => c.charCodeAt(0))

// 90 על 60 נקודות
const graphic = `<a:graphic><a:graphicData uri="${DRAW}picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="1" name="א"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rId5"><a:lum bright="10000"/><a:extLst><a:ext uri="{28A0092B-C50C-407E-A947-70E740481C1C}"><a14:useLocalDpi xmlns:a14="http://schemas.microsoft.com/office/drawing/2010/main" val="0"/></a:ext><a:ext uri="{96DAC541-7B7A-43D3-8B79-37D633B846F1}"><asvg:svgBlip xmlns:asvg="http://schemas.microsoft.com/office/drawing/2016/SVG/main" r:embed="rId6"/></a:ext></a:extLst></a:blip><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="1143000" cy="762000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:effectLst><a:glow rad="63500"><a:srgbClr val="FF0000"/></a:glow></a:effectLst></pic:spPr></pic:pic></a:graphicData></a:graphic>`
const about = id =>
  `<wp:extent cx="1143000" cy="762000"/><wp:effectExtent l="19050" t="0" r="0" b="0"/>@<wp:docPr id="${id}" name="ציור ${id}" title="שם" descr="תיאור"><a:hlinkClick r:id="rId7"/><a:extLst><a:ext uri="{FF2B5EF4-FFF2-40B4-BE49-F238E27FC236}"><a16:creationId xmlns:a16="http://schemas.microsoft.com/office/drawing/2014/main" id="{00000000-0008-0000-0000-000002000000}"/></a:ext></a:extLst></wp:docPr><wp:cNvGraphicFramePr/>${graphic}`
const drawing = xml => `<w:r><w:drawing>${xml}</w:drawing></w:r>`
const inline = id =>
  drawing(`<wp:inline distT="0" distB="0" distL="0" distR="0">${about(id).replace('@', '')}</wp:inline>`)
const floating = id =>
  drawing(
    `<wp:anchor distT="0" distB="0" distL="50800" distR="50800" simplePos="0" relativeHeight="7" behindDoc="0" locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="page"><wp:posOffset>1270000</wp:posOffset></wp:positionH><wp:positionV relativeFrom="paragraph"><wp:posOffset>127000</wp:posOffset></wp:positionV>${about(id).replace('@', '<wp:wrapTight wrapText="bothSides"><wp:wrapPolygon><wp:start x="0" y="0"/></wp:wrapPolygon></wp:wrapTight>')}</wp:anchor>`
  )
const run = t => `<w:r><w:rPr><w:rtl/></w:rPr><w:t xml:space="preserve">${t}</w:t></w:r>`
const p = (...runs) => `<w:p><w:pPr><w:bidi/></w:pPr>${runs.join('')}</w:p>`
const words = 'ענן שלג ברד גשם רוח ערפל '.repeat(14)
const BODY = [
  p(run('ענן שלג '), inline(1), run(words)),
  '<w:p><w:pPr><w:spacing w:before="240" w:after="360"/></w:pPr><w:bookmarkStart w:id="4" w:name="תמונה"/>' +
    inline(2) +
    '<w:bookmarkEnd w:id="4"/></w:p>',
  p(run(words)),
  p(floating(3), run(words)),
  p(run('סוף'))
].join('')
const file = zipSync({
  '[Content_Types].xml': strToU8(
    `<Types xmlns="${PACKAGE}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="svg" ContentType="image/svg+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`
  ),
  '_rels/.rels': strToU8(
    `<Relationships xmlns="${PACKAGE}relationships"><Relationship Id="rId1" Type="${OFFICE}/officeDocument" Target="word/document.xml"/></Relationships>`
  ),
  'word/_rels/document.xml.rels': strToU8(
    `<Relationships xmlns="${PACKAGE}relationships"><Relationship Id="rId5" Type="${OFFICE}/image" Target="media/a.png"/><Relationship Id="rId6" Type="${OFFICE}/image" Target="media/a.svg"/><Relationship Id="rId7" Type="${OFFICE}/hyperlink" Target="https://example.com/" TargetMode="External"/></Relationships>`
  ),
  'word/media/a.png': png,
  'word/media/a.svg': strToU8(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 40"><path d="M0 0h60v40H0z"/></svg>'
  ),
  'word/document.xml': strToU8(
    `<w:document xmlns:w="${W}" xmlns:r="${OFFICE}" xmlns:wp="${DRAW}wordprocessingDrawing" xmlns:a="${DRAW}main" xmlns:pic="${DRAW}picture" xmlns:v="urn:schemas-microsoft-com:vml"><w:body>${BODY}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr></w:body></w:document>`
  )
})
const saved = async () => {
  const read = zipParts((await writeWordDocx(app.view.state.doc, app.meta, app.tab.wordPkg)).bytes.slice().buffer),
    xml = new TextDecoder().decode(await read('word/document.xml', true))
  return xml.slice(xml.indexOf('<w:body>') + 8, xml.lastIndexOf('<w:sectPr'))
}
/** הציור ה־n במסמך */
const choose = n => {
  const found = []
  app.view.state.doc.descendants((node, pos) => {
    if (/^(word_object|image|inline_image)$/.test(node.type.name)) found.push(pos)
  })
  app.view.dispatch(app.view.state.tr.setSelection(NodeSelection.create(app.view.state.doc, found[n])))
  return found[n]
}

/** התגים שנוספו לקובץ (+) ושירדו ממנו (-). מספר הציור ניתן מחדש */
const change = xml => {
  const tags = text =>
      text
        .replace(/ xmlns:\w+="[^"]*"/g, '')
        .replace(/(<wp:docPr id=)"\d+"/g, '$1""')
        .match(/<[^>]+>|[^<]+/g),
    [was, now] = [tags(BODY), tags(xml)],
    left = [...was],
    added = now.filter(t => {
      const i = left.indexOf(t)
      if (i >= 0) left.splice(i, 1)
      return i < 0
    })
  return [...left.map(t => '- ' + t), ...added.map(t => '+ ' + t)].filter(t => !/[+-] <\//.test(t))
}
const out = {}
await F.openFile(new File([file], 'תמונות.docx'))
await wait(500)
out.untouched = (await saved()) === BODY
const first = app.view.state.doc
const after = async (n, ...steps) => {
  for (const step of steps) {
    choose(n)
    if (typeof step === 'string') await runCommand(step)
    else if (typeof step === 'function') step()
    else {
      const { state } = app.view
      const tr = changePicture(state, state.selection.from, step, app.meta)
      if (tr) app.view.dispatch(tr)
    }
    await wait(30)
  }
  const now = change(await saved())
  for (let i = 0; i < steps.length && !app.view.state.doc.eq(first); i++) undo(app.view.state, app.view.dispatch)
  return [...now, app.view.state.doc.eq(first) && (await saved()) === BODY ? 'הכול חזר' : 'לא חזר']
}
for (const [n, name] of [
  [0, 'inText'],
  [1, 'alone'],
  [2, 'floating']
]) {
  out[name] = {}
  for (const command of 'tone_sepia look_thin look_shadow rotate_right flip_h align_center crop_1_1 crop_ellipse'.split(
    ' '
  ))
    out[name][command] = await after(n, 'image_' + command)
  out[name].alt = await after(n, { alt: 'תיאור חדש' })
  // הגלישה נקבעת בציור, והמראה בתמונה: סדר השינויים לא משנה
  const a = await after(n, 'object_wrap_behind', 'image_tone_sepia'),
    b = await after(n, 'image_tone_sepia', 'object_wrap_behind')
  out[name].wrapped = a
  out[name].eitherOrder = JSON.stringify(a) === JSON.stringify(b)
}
// גודל שנקבע בגרירה ב"עמודי Word" נשאר כשמשנים אחריו את המראה
const sized = place => () => {
  const { state } = app.view
  app.view.dispatch(state.tr.setNodeAttribute(state.selection.from, 'place', place))
}
for (const [n, name] of [
  [0, 'inText'],
  [1, 'alone']
]) {
  const drag = sized({ w: 45, h: 60 })
  out[name].dragged = await after(n, drag)
  out[name].draggedAndEdited = await after(n, drag, 'image_flip_h')
  out[name].editedAndDragged = await after(n, 'image_flip_h', drag)
}
// תמונה אחרת במקומה: הקישור והשם נשארים, והציור הווקטורי של הקודמת לא
canvas.width = 30
canvas.getContext('2d').fillRect(0, 0, 30, 40)
const src = canvas.toDataURL('image/png')
out.replaced = [await after(0, { src, natW: 30, natH: 40 }), await after(1, { src, natW: 30, natH: 40 })]
// מהשורה לשורה משלה, ובחזרה
out.ownLine = await after(0, 'image_block')
out.intoText = await after(1, 'image_inline')
// עותק של התמונה: אותו ציור, במספר משלו
const copyOf = () => {
  const { tr, selection } = app.view.state
  app.view.dispatch(tr.insert(tr.doc.content.size - 1, selection.node.type.create(selection.node.attrs)))
}
out.copied = await after(0, 'image_flip_h', copyOf)
out.caption = await after(1, { caption: 'כיתוב חדש' })
return out
