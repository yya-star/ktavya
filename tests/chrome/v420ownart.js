// עיטור אישי מקובץ SVG (ornaments/readsvg.js, own.js, ui/ownornaments.js): מה נקרא ומה נדחה, הבחירה בחלון המפרידים ובדף
// השער, והציור שנשמר בתוך החיבור ובתוך קובץ Word
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const model = await import('ky/src/doc/model.js')
const { readSvg } = await import('ky/src/ornaments/readsvg.js')
const { useOwn } = await import('ky/src/ornaments/own.js')
const { ornament } = await import('ky/src/shared/ornaments/registry.js')
const { addOwnFile, ownOrnaments } = await import('ky/src/ui/ownornaments.js')
const { dividerDialog } = await import('ky/src/ui/dividerdlg.js')
const { slotPicker } = await import('ky/src/ui/titles/slots.js')
const { serializeTab, parseFile } = await import('ky/src/io/storage.js')
const { exportDOCX } = await import('ky/src/io/export/docx.js')
const { readDocx } = await import('ky/src/io/docx.js')
const wait = ms => new Promise(r => setTimeout(r, ms))
const svg = (inner, attrs = 'viewBox="0 0 100 40"') => `<svg xmlns="http://www.w3.org/2000/svg" ${attrs}>${inner}</svg>`
const read = text => {
  try {
    const { box, paths } = readSvg(text)
    return [
      box,
      ...paths.map(p => [p.d.length > 90 ? p.d.slice(0, 90) + '…' : p.d, p.fill ? 'fill' : p.w, p.tone || ''])
    ]
  } catch (e) {
    return e.message
  }
}
const o = {}
// אותו ריבוע בכמה כתיבות: מוחלט, יחסי, מלבן, מצולע, בתוך הזזה והגדלה
const square = 'M0 0L1000 0L1000 1000L0 1000Z'
o.same = [
  '<path d="M10,10L30,10L30,30L10,30z"/>',
  '<path d="m1e1 10h20v20h-20z"/>',
  '<path d="m10 10 20 0 0 20-20 0z"/>',
  '<rect x="10" y="10" width="20" height="20"/>',
  '<polygon points="10,10 30,10 30,30 10,30"/>',
  '<g transform="translate(5 5) scale(2)"><rect width="10" height="10"/></g>'
].map(s => read(svg(s))[1][0] === square)
o.rotated = read(svg('<rect x="0" y="0" width="40" height="10" transform="rotate(90 20 5)"/>'))[0]
o.arc = read(svg('<path d="M10 20a10 10 0 1120 0z"/>'))
o.circle = read(svg('<circle cx="20" cy="20" r="10" fill="none" stroke="#333" stroke-width="2"/>'))[0]
// שני גוונים, רקע לבן שיורד, מחלקות, ירושה, והסתרה
o.look = read(
  svg(
    '<style>.a{fill:#222}.b,.c{fill:#ddd}</style><rect width="100" height="40" fill="#fff"/><path class="a" d="M0 0h50v20H0z"/>' +
      '<path class="c" d="M50 20h50v20H50z"/><g display="none"><path d="M0 0h1v1z"/></g><g fill="none" stroke="#222"><path d="M0 30h20"/></g>'
  )
)
// שתי צורות חופפות באותו כיוון הן שטח אחד; כיוון הפוך הוא חור
o.union = read(svg('<path d="M0 0h30v30h-30zM10 10h30v30h-30z"/>')).length - 1
o.hole = read(svg('<path d="M0 0h30v30h-30zM10 10v10h10v-10z"/>')).length - 1
const shape = '<path d="M0 0h30v30z"/>'
o.refused = Object.fromEntries(
  Object.entries({
    script: shape + '<script>1</script>',
    handler: '<path d="M0 0h30v30z" onclick="1"/>',
    link: `<a href="https://example.com">${shape}</a>`,
    image: shape + '<image href="data:image/png;base64,AA"/>',
    text: shape + '<text>א</text>',
    use: shape + '<use href="#x"/>',
    gradient: '<path d="M0 0h30v30z" fill="url(#g)"/>',
    sheet: '<style>@import "x";</style>' + shape,
    foreign: shape + '<foreignObject/>',
    animation: '<path d="M0 0h30v30z"><animate/></path>',
    other: shape + '<filter/>',
    damaged: '<path d="M0 0h30v"/>',
    empty: '<g/>'
  }).map(([k, v]) => [k, read(svg(v))])
)
o.refused.entity = read('<!DOCTYPE svg [<!ENTITY a "b">]>' + svg(shape))
o.refused.html = read('<html></html>')
o.refused.broken = read('<svg')
// רשומה ששונתה ביד בקובץ של חיבור
o.tampered = [
  { box: [10, 10], paths: [{ d: 'M0 0L9 9Z"/><script>', fill: true }] },
  { box: [10, 10], paths: [{ d: 'M0 0L9 9Z', fill: true, onload: '1' }] },
  { box: ['10', 10], paths: [{ d: 'M0 0L9 9Z', fill: true }] }
].map(x => useOwn('ענף', x))

// הרשימה, והחלון של המפרידים
const leaf = svg('<path d="M0 20C30 0 70 0 100 20C70 40 30 40 0 20Z"/><path d="M0 20H100" stroke="#ccc" fill="none"/>')
const rec = await addOwnFile(leaf, 'עלה שלי')
o.again = (await addOwnFile(leaf, 'שם אחר')).id === rec.id && ownOrnaments().length === 1
o.bad = (await addOwnFile(svg(shape + '<script/>'), 'ענף')) === null
o.toast = [...document.querySelectorAll('.toast')].at(-1)?.firstChild.textContent
const doc = S.nodes.doc.create(null, [S.nodes.paragraph.create({ id: 'p' }, S.text('ענף ועלה בגינה'))])
F.addTab(F.makeTab(doc, model.newDocMeta('בדיקה')))
const card = () => document.querySelector(`.gal-dividers .gal-card[data-id="${rec.id}"]`),
  drop = () => [...document.querySelectorAll('.own-bar .btn')].at(-1)
dividerDialog(null)
await wait(300)
o.group = card()?.closest('section').getAttribute('aria-label')
o.dropHidden = drop().hidden
card().click()
o.dropShown = !drop().hidden
o.preview = document.querySelectorAll('.dv-prev svg path').length > 0
document.querySelector('.dlg .pri').click()
await wait(300)
const inDoc = d => {
  let kind = null
  d.descendants(n => void (n.type.name === 'divider' && (kind = n.attrs.kind)))
  return kind
}
o.inserted = inDoc(app.view.state.doc) === rec.id
o.drawn = document.querySelectorAll('.ProseMirror .dvo svg path').length > 0
const picked = []
const slots = slotPicker((slot, id) => picked.push([slot, id === rec.id]))
slots.el.querySelectorAll('.tg-slot')[1].click()
slots.el.querySelector(`[data-id="${rec.id}"]`).click()
o.slot = picked
slots.el.querySelectorAll('.tg-slot')[0].click()
o.notFrame = !slots.el.querySelector(`[data-id="${rec.id}"]`) && slots.el.querySelector('.own-bar').hidden

// הציור בתוך הקובץ, ובלעדיו אין בו שדה נוסף
const file = serializeTab(app.tab, app.view.state)
o.saved = file.ornaments.map(x => [x.name, x.paths.length])
const opened = parseFile(JSON.stringify(file))
o.opened = [inDoc(opened.doc) === rec.id, opened.copyOnly, opened.warnings.length]
o.changedByHand = parseFile(
  JSON.stringify({ ...file, ornaments: [{ name: 'א', box: [1, 1], paths: [{ d: 'x' }] }] })
).copyOnly
o.plain = 'ornaments' in serializeTab(app.tab, { ...app.view.state, doc, config: app.view.state.config })
const bytes = await exportDOCX(app.view.state.doc, app.meta, {}).blob.arrayBuffer()
// שם אחר בזיכרון חוזר לשם שבקובץ: הציור נקרא מהקובץ עצמו
const fromFile = async open => {
  useOwn('אחר', rec)
  await open()
  return ornament(rec.id).name
}
o.word = [await fromFile(async () => (o.wordKind = inDoc((await readDocx(bytes)).doc) === rec.id)), o.wordKind]
o.ktav = await fromFile(async () => parseFile(JSON.stringify(file)))
return o
