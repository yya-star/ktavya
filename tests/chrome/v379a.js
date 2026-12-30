// הממשק המוכר (familiarUi): סוגי ההערות של חיבור חדש, סוגים נוספים בצד ימין ובצד שמאל בדפי הכתיבה ובשני מנועי העימוד,
// הוספת סוג, שמות המדורים לפי התבנית, צורות הדף במסך הפתיחה, וההודעות הקופצות נקראות
const { app } = await import('ky/src/ctx.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newDocMeta, applyBookPreset } = await import('ky/src/doc/model.js')
const { applyNewDocLayout } = await import('ky/src/ui/pages/printlayout.js')
const { addNoteType, shownSystems } = await import('ky/src/doc/notetypes.js')
const { runCommand, shortcutMap } = await import('ky/src/commands.js')
const { layoutDocument } = await import('ky/src/layout/layout.js')
const { exportDOCX } = await import('ky/src/io/export.js')
const { normalizeMeta } = await import('ky/src/io/storage.js')
const { openStartScreen } = await import('ky/src/ui/shell/startscreen.js')
const { toast } = await import('ky/src/ui/dom.js')
const strFromU8 = b => new TextDecoder().decode(b)
const wait = ms => new Promise(r => setTimeout(r, ms))
async function unzip(u8) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength)
  let e = u8.length - 22
  while (dv.getUint32(e, true) !== 0x06054b50) e--
  let o = dv.getUint32(e + 16, true)
  const n = dv.getUint16(e + 10, true),
    out = {}
  for (let i = 0; i < n; i++) {
    const m = dv.getUint16(o + 10, true),
      ps = dv.getUint32(o + 20, true),
      nl = dv.getUint16(o + 28, true),
      loc = dv.getUint32(o + 42, true),
      name = strFromU8(u8.subarray(o + 46, o + 46 + nl))
    o += 46 + nl + dv.getUint16(o + 30, true) + dv.getUint16(o + 32, true)
    const st = loc + 30 + dv.getUint16(loc + 26, true) + dv.getUint16(loc + 28, true),
      raw = u8.slice(st, st + ps)
    out[name] =
      m === 0
        ? raw
        : new Uint8Array(
            await new Response(
              new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
            ).arrayBuffer()
          )
  }
  return out
}
const o = {}
Object.assign(app.prefs, { familiarUi: true, newDocLayout: 'print', writeLayout: 'pages', noteStrip: 'top' })
const shown = meta => shownSystems(meta).map(s => [s.name, s.key])
const buttons = () => [...document.querySelectorAll('.series-buttons .note-tool')].map(b => b.textContent)

// סוגי ההערות לפי התבנית
for (const preset of [null, 'booklet', 'columns', 'mb', 'gemara', 'sa'])
  o['types ' + preset] = shown(applyNewDocLayout(applyBookPreset(newDocMeta(), preset), preset))

// חיבור רגיל: דף ריק, ששת סוגי ההערות, ושני סוגים שהמשתמש הוסיף בצדי הדף
await app.file.newDoc()
await wait(600)
o.blank = [app.view.state.doc.childCount, app.view.state.doc.textContent, !!document.querySelector('.blank-doc')]
o.sidePane = document.querySelector('.outline').classList.contains('hidden')
o.buttons = buttons()
const right = addNoteType(app.meta, 'right', 'מצד ימין'),
  left = addNoteType(app.meta, 'left', 'מצד שמאל')
app.metaChanged()
await wait(200)
o.sideKeys = [right.key, left.key]
const type = text => app.activeView().dispatch(app.activeView().state.tr.insertText(text))
type('שורה ראשונה של החיבור')
o.hintGone = !document.querySelector('.blank-doc')
for (const [key, text] of [
  ['1', 'למטה'],
  ['7', 'מימין'],
  ['8', 'משמאל']
]) {
  const id = shortcutMap()['Mod-' + key]
  runCommand(id)
  await wait(350)
  type(text)
  runCommand(id)
  await wait(250)
  type(' המשך')
}
await wait(700)
const P = app.meta.layout.page
o.margins = [P.inner, P.outer]
// מי שהצר את השוליים אחר כך – הם לא מתרחבים שוב
P.inner = 25
runCommand(shortcutMap()['Mod-7'])
await wait(300)
o.keptMargin = P.inner
runCommand('undo')
P.inner = 42
app.metaChanged()
await wait(500)
const paper = document.querySelector('.paper').getBoundingClientRect()
o.writing = [...document.querySelectorAll('.pw-margin .pw-side')].map(e => {
  const r = e.getBoundingClientRect()
  return [r.left > paper.left + paper.width / 2 ? 'right' : 'left', e.innerText.replace(/\s+/g, ' ').trim()]
})

// אותם הערות בשני מנועי העימוד, ושום הערה לא הולכת לאיבוד
for (const engine of ['book', 'lines']) {
  app.prefs.layoutEngine = engine
  const root = document.createElement('div')
  root.style.cssText = 'position:fixed;top:0;right:-30000px;width:2400px'
  document.body.append(root)
  const out = document.createElement('div')
  root.append(out)
  const box = root.appendChild(document.createElement('div'))
  const { pages, engine: used } = await layoutDocument(app.view.state.doc, app.meta, box, out, {})
  o[engine] = {
    ownEngine: (used === 'lines') === (engine === 'lines'),
    pages: pages.length,
    margins: [...pages[0].querySelectorAll('.flow-margin')]
      .filter(m => m.textContent)
      .map(m => [m.dataset.side, m.textContent.replace(/\s+/g, ' ').trim()]),
    bottom: pages[0].querySelector('.flow-notesbox, .flow-notes')?.textContent.includes('למטה')
  }
  root.remove()
}

// ב־Word הערות הצד הן הערות שוליים, ושאר הסוגים נכתבים ברשימה בסוף המסמך
const { blob } = exportDOCX(app.view.state.doc, app.meta)
const files = await unzip(new Uint8Array(await blob.arrayBuffer()))
const part = name => strFromU8(files[`word/${name}.xml`])
o.word = [part('document').includes('למטה'), ...['מימין', 'משמאל'].map(t => part('footnotes').includes(t))]

// הוספת סוג, ושמירה וטעינה
const added = addNoteType(app.meta, 'right', 'מקורות')
app.metaChanged()
await wait(200)
o.added = [added.key, added.side, buttons()]
o.reload = shown(normalizeMeta(JSON.parse(JSON.stringify(app.meta))))

// חיבור מגרסה קודמת, ובו השם "מדור 1": בתבנית הוא מקבל את שם המדור
app.meta.systems.find(s => s.role === 'main').name = 'מדור 1'
// מעבר לתבנית: הכפתורים בשמות המדורים, ושם שהמשתמש נתן נשאר
app.meta.systems.find(s => s.role === 'ext').name = 'השם שלי'
app.ui.setTemplate('mb')
await wait(600)
o.template = shown(app.meta)

// משנה ברורה: "כך ייראה הדף", ולחיצה על מדור מוסיפה בו הערה
await app.file.newDoc('mb')
await wait(900)
o.guide = [...document.querySelectorAll('.page-guide .psh-named')].map(e => e.querySelector('strong, span').textContent)
document.querySelector('.page-guide .psh-main').click()
await wait(400)
o.guideNote = app.sys(app.activeInner?.node.attrs.sys)?.name

// מסך הפתיחה: הצורות, ובכיבוי – הכרטיסים הקודמים
openStartScreen([])
o.shapes = [...document.querySelectorAll('.ss-shape')].map(b => b.dataset.shape)
document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
app.prefs.familiarUi = false
openStartScreen([])
o.oldCards = document.querySelectorAll('.ss-card').length
document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
o.oldTypes = applyNewDocLayout(newDocMeta()).systems.map(s => s.name)

// ניגודיות ההודעה הקופצת
toast('בדיקה')
const cs = getComputedStyle([...document.querySelectorAll('.toast')].at(-1))
const light = c =>
  c
    .match(/[\d.]+/g)
    .slice(0, 3)
    .map(v => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4))
    .reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0)
const [a, b] = [light(cs.color), light(cs.backgroundColor)].sort((x, y) => y - x)
o.toastReadable = (a + 0.05) / (b + 0.05) > 7
return o
