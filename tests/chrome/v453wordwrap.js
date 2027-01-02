// גלישת טקסט סביב תמונה במסמך Word פתוח: כל אחת מחמש האפשרויות נכתבת לציור שבקובץ, ושאר הציור נשאר כמו שהיה
const { zipSync, strToU8 } = await import('fflate')
const { NodeSelection } = await import('prosemirror-state')
const { undo } = await import('prosemirror-history')
const { zipParts } = await import('ky/src/io/docx.js')
const { writeWordDocx } = await import('ky/src/word/wordmode.js')
const { convertContent } = await import('ky/src/word/wordlayout/convert.js')
const { runCommand, commands } = await import('ky/src/commands.js')
const { wordCommandLimit } = await import('ky/src/commands/availability.js')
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

// 90 על 60 נקודות. lum – אפקט שרושם אינו מכיר, והוא צריך להישאר
const graphic = `<a:graphic><a:graphicData uri="${DRAW}picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="1" name="א"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rId5"><a:lum bright="10000"/></a:blip><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="1143000" cy="762000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic>`
const about = id =>
  `<wp:extent cx="1143000" cy="762000"/><wp:effectExtent l="19050" t="0" r="0" b="0"/>@<wp:docPr id="${id}" name="ציור ${id}" descr="תיאור"/><wp:cNvGraphicFramePr/>${graphic}`
const drawing = xml => `<w:r><w:drawing>${xml}</w:drawing></w:r>`
const inline = id =>
  drawing(`<wp:inline distT="0" distB="0" distL="0" distR="0">${about(id).replace('@', '')}</wp:inline>`)
const floating = id =>
  drawing(
    `<wp:anchor distT="0" distB="0" distL="50800" distR="50800" simplePos="0" relativeHeight="7" behindDoc="0" locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="page"><wp:posOffset>1270000</wp:posOffset></wp:positionH><wp:positionV relativeFrom="paragraph"><wp:posOffset>127000</wp:posOffset></wp:positionV>${about(id).replace('@', '<wp:wrapTight wrapText="bothSides"><wp:wrapPolygon><wp:start x="0" y="0"/></wp:wrapPolygon></wp:wrapTight>')}</wp:anchor>`
  )
const old = `<w:r><w:pict><v:shape style="width:60pt;height:40pt"><v:imagedata r:id="rId5"/></v:shape></w:pict></w:r>`
const run = t => `<w:r><w:rPr><w:rtl/></w:rPr><w:t xml:space="preserve">${t}</w:t></w:r>`
const p = (...runs) => `<w:p><w:pPr><w:bidi/></w:pPr>${runs.join('')}</w:p>`
const words = 'ענן שלג ברד גשם רוח ערפל '.repeat(14)
const BODY = [
  p(run('ענן שלג '), inline(1), run(words)),
  p(inline(2)),
  p(run(words)),
  p(floating(3), run(words)),
  p(run('ברד '), old, run(words)),
  p(run('סוף'))
].join('')
const file = zipSync({
  '[Content_Types].xml': strToU8(
    `<Types xmlns="${PACKAGE}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`
  ),
  '_rels/.rels': strToU8(
    `<Relationships xmlns="${PACKAGE}relationships"><Relationship Id="rId1" Type="${OFFICE}/officeDocument" Target="word/document.xml"/></Relationships>`
  ),
  'word/_rels/document.xml.rels': strToU8(
    `<Relationships xmlns="${PACKAGE}relationships"><Relationship Id="rId5" Type="${OFFICE}/image" Target="media/a.png"/></Relationships>`
  ),
  'word/media/a.png': png,
  'word/document.xml': strToU8(
    `<w:document xmlns:w="${W}" xmlns:r="${OFFICE}" xmlns:wp="${DRAW}wordprocessingDrawing" xmlns:a="${DRAW}main" xmlns:pic="${DRAW}picture" xmlns:v="urn:schemas-microsoft-com:vml"><w:body>${BODY}<w:sectPr/></w:body></w:document>`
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
const WRAPS = ['inline', 'square', 'topbottom', 'behind', 'front']
/** מה השתנה בקובץ: מסגרת הציור בלי התמונה עצמה, והאם כל השאר נשאר */
const change = xml => {
  const frames = xml.match(/<wp:(inline|anchor)[ >].*?<\/wp:\1>/g),
    were = BODY.match(/<wp:(inline|anchor)[ >].*?<\/wp:\1>/g),
    at = frames.findIndex((f, i) => f !== were[i])
  if (at < 0) return xml === BODY ? 'כמו במקור' : 'השתנה מחוץ לציור'
  const kept = [graphic, `name="ציור ${at + 1}" descr="תיאור"`, '<wp:effectExtent l="19050"'].every(x =>
    frames[at].includes(x)
  )
  return [
    kept && xml.replace(frames[at], were[at]) === BODY,
    frames[at]
      .replace(graphic, '')
      .replace(/ dist.="\d+"/g, '')
      // המקום תלוי ברוחב האותיות של הגופן: מעוגל לסנטימטרים
      .replace(/(<wp:posOffset>)(\d+)/g, (_, tag, emu) => tag + Math.round(emu / 720000) + ' ס״מ בערך')
  ]
}
/** איפה הציור בדף: ביחס לטור ולפסקה שלו, ואיפה הטקסט שבשורה שלידו */
const shown = async () => {
  await wait(250)
  const dom = app.view.nodeDOM(app.view.state.selection.from),
    css = getComputedStyle(dom)
  return [css.float, css.position, css.display, css.zIndex].join(' ')
}
const out = {}
await F.openFile(new File([file], 'גלישה.docx'))
await wait(500)
out.allowed = WRAPS.map(w => wordCommandLimit('object_wrap_' + w, app))
out.untouched = (await saved()) === BODY
out.names = WRAPS.map(w => commands.get('object_wrap_' + w).short)
const active = () => WRAPS.filter(w => commands.get('object_wrap_' + w).active(app.view.state)).join()
for (const [n, name] of [
  [0, 'inText'],
  [1, 'alone'],
  [2, 'floating']
]) {
  out[name] = {}
  choose(n)
  out[name].was = [app.view.state.selection.node.type.name, active()]
  for (const wrap of WRAPS) {
    choose(n)
    const before = app.view.state.doc
    runCommand('object_wrap_' + wrap)
    await wait(50)
    const now = [active(), await shown(), change(await saved())]
    if (!app.view.state.doc.eq(before)) undo(app.view.state, app.view.dispatch)
    out[name][wrap] = [...now, app.view.state.doc.eq(before), (await saved()) === BODY]
  }
}
// הפקודה שבסרגל: טקסט מסביב, ולחיצה נוספת מחזירה את הציור בדיוק כמו שהיה
choose(0)
runCommand('image_wrap')
await wait(50)
out.button = [active(), commands.get('image_wrap').active(app.view.state)]
runCommand('image_wrap')
await wait(50)
out.button.push(active(), (await saved()) === BODY)
// ציור במבנה הישן נשאר כמו שהוא
choose(3)
runCommand('object_wrap_square')
await wait(50)
out.old = [active(), (await saved()) === BODY]
// תמונה שנוספה כאן בתוך השורה
choose(0)
const { src } = app.view.state.selection.node.attrs,
  end = app.view.state.doc.content.size - 1
app.view.dispatch(
  app.view.state.tr.insert(end, app.view.state.schema.nodes.inline_image.create({ src, w: 20, natW: 60, natH: 40 }))
)
choose(4)
runCommand('object_wrap_behind')
await wait(50)
const made = (await saved()).slice(BODY.length - 60)
out.added = [
  active(),
  await shown(),
  /<wp:anchor [^>]*behindDoc="1"/.test(made),
  /<wp:wrapNone\/>/.test(made),
  /<wp:inline/.test(made)
]
// בהמרה לחיבור רושם התמונה שלבדה בפסקה נשארת עטופה
choose(1)
runCommand('object_wrap_square')
await wait(50)
const converted = convertContent(app.view.state.doc, app.tab.wordPkg.objects)
out.converted = []
converted.descendants(n => {
  if (/image/.test(n.type.name))
    out.converted.push([n.type.name, n.attrs.wrap ?? null, n.attrs.align ?? null, n.attrs.place])
})
return out
