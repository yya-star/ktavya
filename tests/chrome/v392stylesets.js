// לשונית "עיצוב": ערכות סגנון מוכנות ואישיות, צבעי ערכה, גופני ערכה, ששת ריווחי הפסקאות של Word, ו"קביעה כברירת מחדל"
// למסמכים חדשים. כל פעולה היא צעד ביטול אחד, נראית בעורך ובשני מנועי העימוד, ונשמרת בקובץ וב־Word
const { app } = await import('ky/src/ctx.js')
const { userPrefs } = await import('ky/src/ctx/prefs.js')
const { runCommand, commands } = await import('ky/src/commands.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const { serializeTab, parseFile } = await import('ky/src/io/storage.js')
const { exportDOCX } = await import('ky/src/io/export.js')
const { zipParts } = await import('ky/src/io/docx.js')
const { newDocMeta, switchTemplate } = await import('ky/src/doc/model.js')
const { STYLE_SETS, currentSet, fieldsOf, setFields } = await import('ky/src/doc/stylesets.js')
const { layoutDocument } = await import('ky/src/layout/layout.js')
const wait = ms => new Promise(r => setTimeout(r, ms))
await app.file.newDoc('plain')
await wait(500)
let v = app.view
const o = {}
const P = (text, attrs = {}) => S.nodes.paragraph.create({ id: newId(), ...attrs }, S.text(text))
const H = (level, text) => S.nodes.heading.create({ id: newId(), level }, S.text(text))
const cell = text => S.nodes.table_cell.create(null, P(text))
const table = look =>
  S.nodes.table.create(
    { look },
    ['א', 'ב', 'ג'].map(t => S.nodes.table_row.create(null, [cell(t), cell('תא')]))
  )
const fill = () =>
  v.dispatch(
    v.state.tr.replaceWith(0, v.state.doc.content.size, [
      H(1, 'שער ראשון'),
      P('טקסט הגוף של החיבור'),
      H(2, 'פתיחה'),
      P('ציטוט ממקור', { style: 'source' }),
      table('band-blue header rows'),
      table('soft-gold header'),
      table('grid header'),
      P('סגנון של המשתמש', { style: 'umine' })
    ])
  )
const own = () => {
  // סגנון שיצר המשתמש ונראה כמו הגוף, חוץ מהיישור
  app.meta.styles.para.umine = { ...app.meta.styles.para.body, name: 'שלי', align: 'center' }
  app.metaChanged()
}
own()
fill()
await wait(700)
const dom = tag => v.dom.querySelector(tag)
const css = (e, ...keys) => {
  const c = getComputedStyle(e)
  return keys.map(k => (k === 'fontFamily' ? c[k].split(',')[0].replaceAll('"', '') : c[k]))
}
const dlg = () => [...document.querySelectorAll('.dlg')].at(-1)
const press = label => [...dlg().querySelectorAll('button')].find(b => b.textContent.trim() === label).click()

// ---- המראה של חיבור חדש הוא הערכה הראשונה, ולכל ערכה מראה שונה ----
o.fresh = [currentSet(newDocMeta()), JSON.stringify(fieldsOf(newDocMeta())) !== '{}']
o.sets = STYLE_SETS.map(s => s.id)
o.different = new Set(STYLE_SETS.map(s => JSON.stringify(setFields(s)))).size === STYLE_SETS.length

// ---- לחיצה על כרטיס בגלריה ----
const design = document.querySelector('.rtab[data-tab=design]')
design.click()
await wait(200)
const pressed = () => [...document.querySelectorAll('.ribbon .dset-card[aria-pressed=true]')].map(c => c.dataset.set)
o.gallery = [document.querySelectorAll('.ribbon .dset-card').length, pressed()]
document.querySelector('.ribbon [data-set=shaded]').click()
await wait(150)
const seen = () => ({
  h1: css(dom('h1'), 'fontFamily', 'fontSize', 'color', 'backgroundColor', 'textAlign'),
  h2: css(dom('h2'), 'fontSize', 'color', 'backgroundColor', 'textAlign'),
  body: css(dom('p.st-body, p:not([class*=st-])'), 'fontFamily', 'fontSize', 'marginBottom'),
  source: css(dom('p.st-source'), 'fontFamily', 'fontSize'),
  mine: css(dom('p.st-umine'), 'fontFamily', 'fontSize', 'marginBottom', 'textAlign')
})
o.shaded = [seen(), pressed(), app.meta.styles.heading[2].num]
runCommand('undo')
await wait(50)
o.undo = [seen().h1, currentSet(app.meta)]
runCommand('redo')

// ---- שמירה, Word ועימוד ----
const saved = parseFile(JSON.stringify(serializeTab(app.tab)))
o.saved = [saved.copyOnly, currentSet(saved.meta)]
const bytes = new Uint8Array(await exportDOCX(v.state.doc, app.meta, {}).blob.arrayBuffer())
const text = async name => new TextDecoder().decode(await zipParts(bytes.buffer)(name, true))
const first = /<w:p>.*?<\/w:p>/s.exec(await text('word/document.xml'))[0]
o.docx = [
  /w:fill="(\w+)"/.exec(first)?.[1],
  /<w:color w:val="(\w+)"/.exec(first)?.[1],
  /<w:sz w:val="(\d+)"/.exec(first)?.[1]
]
runCommand('style_set_lines')
await wait(100)
const measure = document.createElement('div'),
  out = document.createElement('div')
measure.style.cssText = out.style.cssText = 'position:absolute;left:-30000px;top:0'
document.body.append(measure, out)
const engine = app.prefs.layoutEngine
for (const name of ['lines', 'book']) {
  app.prefs.layoutEngine = name
  const meta = structuredClone(app.meta)
  meta.settings.printLayout = false
  switchTemplate(meta, 'regular')
  out.replaceChildren()
  const r = await layoutDocument(v.state.doc, meta, measure, out, { reuse: {} })
  for (const p of r.pages) if (p instanceof Element && !out.contains(p)) out.append(p)
  await wait(100)
  o[name] = css(out.querySelector('h1'), 'fontFamily', 'fontSize', 'borderBottomStyle', 'textAlign')
}
app.prefs.layoutEngine = engine
measure.remove()
out.remove()

// ---- צבעי ערכה: הכותרות, הקווים שלהן והטבלאות; הטקסט לא משתנה ----
await wait(600)
runCommand('theme_color_wine')
await wait(50)
const looks = () => {
  const list = []
  v.state.doc.descendants(n => {
    if (n.type.name === 'table') list.push(n.attrs.look)
  })
  return list
}
o.colors = [
  css(dom('h1'), 'color', 'borderBottomColor'),
  css(dom('p.st-umine'), 'color'),
  looks(),
  commands.get('theme_color_wine').active()
]
runCommand('undo')
o.colorsUndo = [css(dom('h1'), 'color'), looks()]
// כותרת לבנה על רקע מלא נשארת לבנה, והרקע הוא שמשתנה
runCommand('style_set_shaded')
runCommand('theme_color_green')
o.white = [app.meta.styles.heading[1].color, app.meta.styles.heading[1].shade, app.meta.styles.heading[2].shade]
runCommand('theme_color_black')
o.black = [app.meta.styles.heading[1].shade, app.meta.styles.heading[2].color ?? null]

// ---- גופני ערכה: מהתפריט, ומהחלון ----
runCommand('style_set_reset')
await wait(200)
document.querySelector('.ribbon [data-tool=themefonts]').click()
const menuItems = () => [...document.querySelectorAll('.menu .mi')]
o.fontMenu = menuItems().map(x =>
  [x.textContent.replace('✓', '').trim().replace(/^אב/, ''), x.getAttribute('aria-checked')].join('|')
)
menuItems()[4].click()
await wait(50)
o.fonts = [css(dom('h1'), 'fontFamily'), css(dom('p.st-umine'), 'fontFamily'), css(dom('p.st-source'), 'fontFamily')]
runCommand('theme_fonts')
await wait(200)
const [heading, body] = dlg().querySelectorAll('select')
const choose = (field, value) => {
  field.value = value
  field.dispatchEvent(new Event('change', { bubbles: true }))
}
choose(heading, 'Noto Serif Hebrew')
choose(body, 'David Libre')
o.fontSample = css(dlg().querySelector('.tf-title'), 'fontFamily')
press('החלה על כל החיבור')
await wait(80)
o.customFonts = [css(dom('h1'), 'fontFamily'), css(dom('p.st-umine'), 'fontFamily'), app.meta.styles.para.note.font]

// ---- ריווח פסקאות: ששת הערכים של Word, והחזרה לרגיל ----
o.spacing = ['none', 'compact', 'tight', 'open', 'relaxed', 'double'].map(id => {
  runCommand('doc_spacing_' + id)
  const st = app.meta.styles.para.body
  return [st.lh, st.spaceAfter, app.meta.styles.para.umine.lh, commands.get('doc_spacing_' + id).active()].join()
})
await wait(50)
o.spacingSeen = css(dom('p.st-umine'), 'lineHeight', 'fontSize', 'marginBottom')
runCommand('doc_spacing_reset')
o.spacingReset = ['body', 'source', 'summary', 'note'].map(k =>
  [app.meta.styles.para[k].lh, app.meta.styles.para[k].spaceAfter].join()
)

// ---- ערכה אישית: שמירה, החלה על חיבור אחר, מחיקה; וערכה פגומה מההעדפות לא נכנסת ל־CSS ----
runCommand('style_set_torani')
runCommand('theme_color_brown')
runCommand('style_set_save')
await wait(150)
dlg().querySelector('input').value = 'הספר שלי'
press('אישור')
await wait(100)
o.mine = userPrefs.prefs.styleSets.map(s => [s.name, Object.keys(s.look).length > 40])
await app.file.newDoc('plain')
await wait(500)
v = app.view
own()
fill()
document.querySelector('.ribbon .dset-more').click()
await wait(60)
const panel = () => document.querySelector('.dset-panel')
o.panel = [...panel().querySelectorAll('figcaption')].slice(0, 2).map(x => x.firstChild.textContent)
panel().querySelector('.dset-card').click()
await wait(100)
o.mineApplied = [
  css(dom('h1'), 'color', 'borderTopStyle'),
  currentSet(app.meta, userPrefs.prefs.styleSets).startsWith('my-')
]
document.querySelector('.ribbon .dset-more').click()
await wait(60)
panel().querySelector('.dset-del').click()
await wait(60)
o.mineDeleted = userPrefs.prefs.styleSets.length
userPrefs.prefs.styleSets = [
  {
    id: 'bad',
    name: 'x',
    look: {
      'para.body.font': 'א";}body{',
      'para.body.size': 1e9,
      'heading.1.edges': 'top=evil(),9,red,1',
      'settings.noteRule': 'x'
    }
  },
  { id: '../x', name: 'y', look: { 'para.body.size': 12 } },
  null
]
const { mySets } = await import('ky/src/commands/design.js')
o.badSets = mySets()
userPrefs.prefs.styleSets = []

// ---- קביעה כברירת מחדל ----
runCommand('style_set_office')
Object.assign(app.meta.layout.page, { size: 'A5', w: 148, h: 210, top: 15, bottom: 16, inner: 17, outer: 18 })
Object.assign(app.meta.layout.page, { header: true, headerText: 'ראש העמוד', pageNum: 'top-outer' })
app.metaChanged()
runCommand('design_default')
await wait(200)
o.dialog = [...dlg().querySelectorAll('.nd-choice b')].map(x => x.textContent)
press('קביעה')
await wait(60)
const facts = m => [
  currentSet(m),
  ...['w', 'h', 'top', 'bottom', 'inner', 'outer', 'header', 'headerText', 'pageNum'].map(k => m.layout.page[k]),
  !!m.styles.para.umine
]
await app.file.newDoc('plain')
await wait(500)
o.newDoc = facts(app.meta)
await app.file.newDoc('gemara')
await wait(500)
o.torani = [currentSet(app.meta), app.meta.layout.page.w]
// הגופן מחלון הגופן נכנס לאותה העדפה
const { saveNewDocFont } = await import('ky/src/doc/newdocdesign.js')
saveNewDocFont({ font: 'Noto Serif Hebrew', size: 14 })
await app.file.newDoc('plain')
await wait(400)
o.withFont = [
  app.meta.styles.para.body.font,
  app.meta.styles.para.body.size,
  app.meta.styles.heading[1].color,
  app.meta.layout.page.w
]
// העדפה פגומה: רק מה שתקין
userPrefs.prefs.newDocDesign = {
  styles: {
    para: { body: { font: 'x";}', size: 12, color: 'red' }, __proto__: {} },
    heading: { 1: { font: 'David Libre', size: 20 } }
  },
  page: { w: 20, h: 9999, top: 'a' }
}
await app.file.newDoc('plain')
await wait(400)
o.badDefault = [app.meta.styles.para.body, app.meta.styles.heading[1], app.meta.layout.page.w]
runCommand('design_default')
await wait(200)
press('חזרה לעיצוב המקורי במסמכים חדשים')
await app.file.newDoc('plain')
await wait(400)
o.restored = [userPrefs.prefs.newDocDesign, facts(app.meta)]
return o
