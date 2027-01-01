// ציורים מכווצים (EMF, WMF) בקובץ Word ישן מוצגים בצבעים שלהם, וציור פגום מוצג כתמונה חסרה בלי לעצור את הפתיחה.
// גם: עיצוב השער של תבנית אישית מוחל על עותק של המסמך
const { app } = await import('ky/src/ctx.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { openFile } = await import('ky/src/io/fileops/open.js')
const { MINE, checkRecord, layoutToRecord } = await import('ky/src/doc/mylayout.js')
const { lookOf } = await import('ky/src/doc/looks.js')
const { deleteMyLayout, saveMyLayout } = await import('ky/src/io/layoutstore.js')
const { coverOf, recordLook } = await import('ky/src/ui/dialogs/mylayouts.js')
const bytes = Uint8Array.from(atob(window.OLDDRAWINGS), c => c.charCodeAt(0))
const o = {}

// הצבע ברבע השמאלי ובשלושת רבעי הרוחב של כל תמונה
const colors = async src => {
  const img = new Image()
  img.src = src
  await img.decode()
  const c = document.createElement('canvas')
  c.width = img.width
  c.height = img.height
  const ctx = c.getContext('2d')
  ctx.drawImage(img, 0, 0)
  return [0.25, 0.75].map(x => [...ctx.getImageData(c.width * x, c.height / 2, 1, 1).data].join())
}
const open = async (data, name) => {
  await openFile(new File([data], name + '.doc'))
  for (let i = 0; i < 100 && app.tab.fileName !== name + '.docx'; i++) await settle(50)
  const pictures = []
  app.view.state.doc.descendants(n => void (n.attrs.src && pictures.push(n.attrs.src)))
  return {
    text: app.view.state.doc.textBetween(0, app.view.state.doc.content.size, '|', ''),
    pictures: await Promise.all(pictures.map(colors)),
    warnings: app.tab.meta.word?.warnings
  }
}
o.drawn = await open(bytes, 'ציורים')

// הציור הראשון פגום: הבתים המכווצים שלו נדרסו
const broken = bytes.slice()
let at = 0
while (!(broken[at] === 0x1a && broken[at + 1] === 0xf0 && broken[at + 56] === 0x78)) at++
broken.fill(0xff, at + 58, at + 90)
o.broken = await open(broken, 'פגום')

// תבנית אישית עם שער
await app.file.newDoc('mb')
await settle(400)
const v = app.view
const cover = (look, art) =>
  S.nodes.title_page.create({ id: 't1', look, art }, [S.nodes.paragraph.create(null, S.text('שם'))])
const fill = node => v.dispatch(v.state.tr.replaceWith(0, v.state.doc.content.size, [node, S.nodes.paragraph.create()]))
fill(cover('gate', { frame: 'gate-ark' }))
const mine = saveMyLayout(checkRecord(layoutToRecord(app.meta, 'שלי', '', lookOf(app.meta), coverOf())))
fill(cover('plain', null))
const looked = recordLook(v.state.doc, MINE + mine.id)
o.cover = [looked.firstChild.attrs.look, v.state.doc.firstChild.attrs.look, looked.textContent]
deleteMyLayout(mine.id)
o.errors = app.errors.length
return o
