// תחנות טאב: כל טאב מגיע לתחנה שלו (התחלה, מרכז, עשרוני, סוף) ואחריהן לתחנות ברירת המחדל – בעורך, בדפי ההדפסה
// ובשני מנועי העימוד, בעברית ובאנגלית. חלון הטאבים, שמירה, העתקה וסבב Word; תחנה ישנה נשארת בסוף השורה
const { app } = await import('ky/src/ctx.js')
const { runCommand } = await import('ky/src/commands.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const { switchTemplate } = await import('ky/src/doc/model.js')
const { layoutDocument } = await import('ky/src/layout/layout.js')
const { exportDOCX } = await import('ky/src/io/export.js')
const { readDocx, zipParts } = await import('ky/src/io/docx.js')
const { metaFromDocx } = await import('ky/src/io/fileops.js')
const { serializeTab, parseFile } = await import('ky/src/io/storage.js')
const { sheetContext, buildSheets } = await import('ky/src/ui/pages/printsheet.js')
const { services } = await import('ky/src/ctx/services.js')
const { DOMParser, DOMSerializer } = await import('prosemirror-model')
const { TextSelection } = await import('prosemirror-state')
const wait = ms => new Promise(r => setTimeout(r, ms))
await app.file.newDoc('plain')
await wait(500)
const v = app.view,
  o = {}
const P = (attrs, text) => S.nodes.paragraph.create({ id: newId(), ...attrs }, S.text(text))
const STOPS = '40:start:none:x;80:center:hyphen:x;120:decimal:dot:x;150:end:line:x'
const long = 'מילים רבות בשורה '.repeat(60)
const nodes = [
  P({ tabs: STOPS }, 'א\tבית\tאמצע\t12.50\tסוף'),
  P({ tabs: STOPS, dir: 'ltr', align: 'left' }, 'a\tstart\tcentre\t12.50\tend'),
  P({ tabs: STOPS, align: 'justify' }, 'א\tבית\tאמצע\t12.50\tסוף ' + long), // ארוכה: נחתכת לשורות
  P({}, 'א\tב\tג'),
  P({ tabs: '100:end:dot' }, 'שם\t33') // תחנה מהחלון הישן: בסוף השורה
]
v.dispatch(v.state.tr.replaceWith(0, v.state.doc.content.size, nodes))
await wait(700)

// המקום של כל קטע (בין טאב לטאב) במ״מ מתחילת הטור: תחילתו, או אמצעו, או הנקודה, או סופו – לפי התחנה
const MM = 96 / 25.4
function places(p, kinds) {
  const texts = []
  const walk = document.createTreeWalker(p, NodeFilter.SHOW_TEXT)
  for (let n = walk.nextNode(); n; n = walk.nextNode()) texts.push(n)
  const all = texts.map(t => t.data).join(''),
    rtl = getComputedStyle(p).direction === 'rtl',
    box = p.getBoundingClientRect(),
    zoom = box.width / parseFloat(getComputedStyle(p).width),
    range = document.createRange()
  const rectOf = (from, to) => {
    let at = 0
    for (const t of texts) {
      if (from >= at && from < at + t.data.length) range.setStart(t, from - at)
      if (to > at && to <= at + t.data.length) range.setEnd(t, to - at)
      at += t.data.length
    }
    return range.getClientRects()[0]
  }
  const along = x => Math.round(((rtl ? box.right - x : x - box.left) / zoom / MM) * 2) / 2
  let from = 0
  return all
    .split('\t')
    .slice(0, kinds.length)
    .map((part, i) => {
      const word = part.split(' ')[0],
        at = kinds[i] === 'point' ? from + part.indexOf('.') : from,
        r = rectOf(at, kinds[i] === 'point' ? at + 1 : from + word.length)
      from += part.length + 1
      const [a, b] = rtl ? [r.right, r.left] : [r.left, r.right]
      return along(kinds[i] === 'start' ? a : kinds[i] === 'end' ? b : (a + b) / 2)
    })
}
const KINDS = ['start', 'start', 'middle', 'point', 'end']
const report = blocks => {
  const width = parseFloat(getComputedStyle(blocks[4]).width) / MM
  return {
    rtl: places(blocks[0], KINDS),
    ltr: places(blocks[1], KINDS),
    long: places(blocks[2], KINDS),
    usual: places(blocks[3], ['start', 'start', 'start']),
    old: Math.abs(places(blocks[4], ['start', 'end'])[1] - width) < 2
  }
}
o.editor = report([...v.dom.querySelectorAll('p.blk')])
o.leaders = [...v.dom.querySelectorAll('p.blk')[0].querySelectorAll('.tabch')].map(
  t => getComputedStyle(t).borderBottomStyle
)

// ---- הקלדה: רק מה שהשתנה נמדד מחדש, והתחנות נשארות ----
v.dispatch(v.state.tr.insertText('ארוכה', 2))
await wait(200)
o.typed = places(v.dom.querySelector('p.blk'), KINDS)
v.dispatch(v.state.tr.delete(2, 7))
await wait(200)

// ---- דפי הכתיבה בהדפסה ----
const host = document.createElement('div')
host.style.cssText = 'position:absolute;left:-30000px;top:0'
document.body.append(host)
buildSheets(sheetContext(services.pageWrite), [0], host)
o.print = report([...host.querySelectorAll('p.blk')])
host.replaceChildren()

// ---- שני מנועי העימוד ----
const measure = document.createElement('div')
measure.style.cssText = host.style.cssText
document.body.append(measure)
const engine = app.prefs.layoutEngine
for (const name of ['lines', 'book']) {
  app.prefs.layoutEngine = name
  const meta = structuredClone(app.meta)
  meta.settings.printLayout = false
  switchTemplate(meta, 'regular')
  Object.assign(meta.layout.page, { w: 210, h: 297, inner: 22, outer: 22 })
  host.replaceChildren()
  const r = await layoutDocument(v.state.doc, meta, measure, host, { reuse: {} })
  for (const p of r.pages) if (p instanceof Element && !host.contains(p)) host.append(p)
  await wait(100)
  o[name] = report([...host.querySelectorAll('p.blk')])
}
app.prefs.layoutEngine = engine
o.wrapped = host.querySelectorAll('p.blk')[2].getBoundingClientRect().height > 60

// ---- שמירה, העתקה, Word ----
app.meta.settings.tabStop = 20
const saved = parseFile(JSON.stringify(serializeTab(app.tab, v.state)))
o.saved = [saved.doc?.child(0).attrs.tabs === STOPS, saved.meta?.settings.tabStop]
const box = document.createElement('div')
box.append(DOMSerializer.fromSchema(S).serializeFragment(v.state.doc.content))
o.copied = DOMParser.fromSchema(S).parse(box).child(0).attrs.tabs === STOPS
const bytes = new Uint8Array(await exportDOCX(v.state.doc, app.meta, {}).blob.arrayBuffer())
const read = async name => new TextDecoder().decode(await zipParts(bytes.buffer)(name, true))
o.xml = /<w:tabs>.*?<\/w:tabs>/.exec(await read('word/document.xml'))[0]
o.gapXml = /<w:defaultTabStop[^>]*>/.exec(await read('word/settings.xml'))?.[0]
const back = await readDocx(bytes.buffer)
o.word = [
  back.doc.child(0).attrs.tabs === STOPS,
  back.doc.child(4).attrs.tabs,
  metaFromDocx('x', back).settings.tabStop
]

// ---- החלון ----
v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, 2)))
runCommand('tabs_dialog')
await wait(400)
const dlg = () => document.querySelector('.dlg.para-tabs')
const press = name => [...dlg().querySelectorAll('button')].find(b => b.textContent === name).click()
const [position, , gap] = [...dlg().querySelectorAll('input[type=number]')].flatMap((x, i) => (i ? [null, x] : [x]))
o.list = [...dlg().querySelectorAll('.ts-list option')].map(x => x.textContent)
o.gapShown = gap.value
press('ניקוי הכול')
position.value = '6'
dlg().querySelector('input[value=center]').click()
dlg().querySelector('input[value=dot]').click()
press('הגדרה')
position.value = '9.5' // לא נלחץ "הגדרה": גם היא נכנסת באישור
gap.value = '1.5'
press('אישור')
await wait(200)
o.set = [v.state.doc.child(0).attrs.tabs, app.meta.settings.tabStop]
// תחנות של הסגנון שבוטלו בפסקה
app.meta.styles.para.body.tabs = '50:start:none'
app.metaChanged()
runCommand('tabs_dialog')
await wait(400)
press('ניקוי הכול')
press('אישור')
await wait(100)
const { frameXml } = await import('ky/src/io/export/docxframe.js')
o.cleared = [v.state.doc.child(0).attrs.tabs, frameXml(v.state.doc.child(0).attrs, app.meta.styles.para.body)]
host.remove()
measure.remove()
return o
