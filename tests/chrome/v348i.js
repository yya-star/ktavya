// מצב Word: שמירה שנייה של קובץ שכבר נשמר מכתביא – קישור ותמונה חדשים מקבלים מזהים פנויים (לא את אלה מהשמירה הקודמת)
const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const O = await import('ky/src/io/fileops/open.js')
const { writeWordDocx } = await import('ky/src/word/wordmode.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const { zipParts } = await import('ky/src/io/docx.js')
const PNG = (r, g, b) => {
  const c = document.createElement('canvas')
  c.width = c.height = 2
  const x = c.getContext('2d')
  x.fillStyle = `rgb(${r},${g},${b})`
  x.fillRect(0, 0, 2, 2)
  return c.toDataURL('image/png')
}
// מוסיף בסוף פסקה עם קישור ותמונה, שומר במצב Word ופותח את התוצאה
const round = async (bytes, name, href, img) => {
  await O.openFile(new File([bytes], name))
  await w(2000)
  const v = app.view
  const link = S.marks.link.create({ href })
  const para = S.nodes.paragraph.create({ id: newId() }, S.text('קישור ' + href, [link]))
  const pic = S.nodes.image.create({ id: newId(), src: img, width: 20 })
  v.dispatch(v.state.tr.insert(v.state.doc.content.size, [para, pic]))
  const { bytes: out } = await writeWordDocx(app.view.state.doc, app.meta, app.tab.wordPkg)
  return new Uint8Array(out)
}
const src = Uint8Array.from(atob(window.FIXW['wordstyles.docx']), c => c.charCodeAt(0))
const b1 = await round(src, 'a.docx', 'https://a.example/', PNG(255, 0, 0))
const b2 = await round(b1, 'b.docx', 'https://b.example/', PNG(0, 0, 255))
const read = zipParts(b2.buffer)
const dec = new TextDecoder()
const rels = dec.decode(await read('word/_rels/document.xml.rels', true))
const docx = dec.decode(await read('word/document.xml', true))
const ids = [...rels.matchAll(/\bId="([^"]+)"/g)].map(m => m[1])
const relOf = id => new RegExp(`Id="${id}"[^>]*Target="([^"]+)"`).exec(rels)?.[1]
const linkTargets = [...docx.matchAll(/<w:hyperlink[^>]*r:id="([^"]+)"/g)].map(m => relOf(m[1]))
const imgTargets = [...docx.matchAll(/r:embed="([^"]+)"/g)].map(m => relOf(m[1]))
const drawIds = [...docx.matchAll(/<wp:docPr\b[^>]*?\bid="(\d+)"/g)].map(m => m[1])
return {
  relIdsUnique: ids.length === new Set(ids).size,
  bothLinks: linkTargets.includes('https://a.example/') && linkTargets.includes('https://b.example/'),
  twoImages: new Set(imgTargets).size >= 2,
  drawingIdsUnique: drawIds.length === new Set(drawIds).size
}
