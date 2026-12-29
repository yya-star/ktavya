// עיצוב מלא בסגנון (stylelook.js), מספור כותרות בהתאמה אישית, ומה שנשמר מזה ב־Word
const { app } = await import('ky/src/ctx.js')
const M = await import('ky/src/doc/model.js')
const F = await import('ky/src/io/fileops.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId, MM } = await import('ky/src/util.js')
const { computeNumbering } = await import('ky/src/editor/plugins.js')
const { exportDOCX } = await import('ky/src/io/export/docx.js')
const { zipParts } = await import('ky/src/io/docx/parts.js')
const { styleEntries } = await import('ky/src/ui/styles/stylelist.js')
const { editStyleCard } = await import('ky/src/ui/styles/stylecard.js')
const { headingNumberDialog } = await import('ky/src/ui/styles/headingnumber.js')
const wait = ms => new Promise(r => setTimeout(r, ms))
const o = {}
const head = (level, name) => S.nodes.heading.create({ id: newId(), level }, S.text(name))
const para = (text, attrs = {}) => S.nodes.paragraph.create({ id: newId(), ...attrs }, S.text(text))
const meta = M.newDocMeta('סגנונות')
const doc = S.nodes.doc.create(null, [
  head(1, 'שער'),
  ...Array.from({ length: 11 }, (_, i) => head(2, 'דבר ' + (i + 1))),
  para('פסקה רגילה עם כמה מילים'),
  para('פסקה בסגנון סיכום', { style: 'summary' })
])
F.addTab(F.makeTab(doc, meta))
await wait(500)
const live = () => app.meta
const dlg = () => [...document.querySelectorAll('.dlg')].at(-1)
const field = name => {
  const label = [...dlg().querySelectorAll('label.l')].find(l => l.textContent.trim() === name),
    next = label?.nextElementSibling
  if (!label) throw Error('אין שדה: ' + name)
  return next.matches('input, select') ? next : next.querySelector('input, select')
}
const put = (name, value) => {
  const f = field(name)
  if (f.type === 'checkbox') f.checked = value
  else f.value = value
  f.dispatchEvent(new Event('input', { bubbles: true }))
  f.dispatchEvent(new Event('change', { bubbles: true }))
}
const press = text => [...dlg().querySelectorAll('button')].find(b => b.textContent.trim() === text).click()
const entry = id => styleEntries().find(e => e.id === id)
const css = (el, ...keys) => keys.map(k => getComputedStyle(el)[k])
const LOOK = ['fontWeight', 'fontStyle', 'textDecorationLine', 'color', 'lineHeight', 'marginTop', 'marginBottom']

// חלון הסגנון של כותרת: אילו נושאים יש, ומה נשמר
editStyleCard(entry('h2'))
o.tabs = [...dlg().querySelectorAll('.topic')].map(b => b.textContent)
o.oldName = dlg().textContent.includes('לפחות שורות אחריה')
put('מודגש', false)
put('נטוי', true)
put('ריווח שורות (מכפיל)', 2)
put('רווח מראש העמוד (מ״מ)', 30)
put('שמירה עם הקטע הבא (שורות)', 3)
o.hiddenBefore = field('לפני המספר').hidden
put('מספור', 'custom')
put('לפני המספר', 'סימן')
put('צורת המספר', 'heb-q')
put('אחרי המספר', ':')
o.shownAfter = !field('לפני המספר').hidden
o.preview = dlg().querySelector('.style-preview-text').textContent
press('עדכון הסגנון בחיבור')
await wait(400)
const h2 = { ...live().styles.heading[2] }
o.saved = h2
const labels = [...computeNumbering(app.view.state.doc, live()).heads.values()]
o.labels = [labels[0], labels.at(-1)]
o.heading = css(app.view.dom.querySelector('h2'), ...LOOK)

// ביטול לא משנה, ופתיחה ועדכון בלי שינוי לא מוסיפים דבר לסגנון
const before = JSON.stringify(live().styles)
editStyleCard(entry('h1'))
put('נטוי', true)
press('ביטול')
o.cancel = JSON.stringify(live().styles) === before
for (const id of ['h1', 'h3', 'body', 'source']) {
  editStyleCard(entry(id))
  press('עדכון הסגנון בחיבור')
  await wait(50)
}
const strip = s => JSON.stringify(s, (k, v) => (v === 0 || v === false || v === null || v === '' ? undefined : v))
o.untouched = strip(live().styles.heading[1]) === strip(JSON.parse(before).heading[1])
o.bodyKeys = Object.keys(live().styles.para.body).filter(k => !(k in JSON.parse(before).para.body))

// סגנון פסקה
editStyleCard(entry('summary'))
put('מודגש', true)
put('קו תחתון', true)
put('ריווח אותיות (אלפיות)', 100)
put('הזחה מהסוף (em)', 2)
put('גבול', 'box')
put('מספור', 'heb-paren')
press('עדכון הסגנון בחיבור')
await wait(500)
const p = app.view.dom.querySelector('p.st-summary')
o.para = css(p, 'fontWeight', 'textDecorationLine', 'letterSpacing', 'marginLeft', 'borderTopStyle', 'borderRightStyle')
o.paraNumber = p.querySelector('.snum')?.textContent

// קיצור לסגנון: מקש תפוס נדחה, ומקש פנוי מחיל את הסגנון על הפסקה שבסמן
const { TextSelection } = await import('prosemirror-state')
const { handleKey, shortcutMap } = await import('ky/src/commands.js')
const stroke = digit =>
  new KeyboardEvent('keydown', {
    key: digit,
    code: 'Digit' + digit,
    ctrlKey: true,
    altKey: true,
    bubbles: true,
    cancelable: true
  })
editStyleCard(entry('summary'))
const record = digit => {
  field('קיצור מקשים').click()
  field('קיצור מקשים').dispatchEvent(stroke(digit))
}
record('1')
o.keyTaken = [field('קיצור מקשים').value, dlg().querySelector('[role=status]').textContent]
record('8')
o.keyFree = field('קיצור מקשים').value
press('עדכון הסגנון בחיבור')
await wait(200)
const at = name => {
  let found = null
  app.view.state.doc.forEach((n, pos) => (found = n.textContent.startsWith(name) ? { n, pos } : found))
  return found
}
app.view.dispatch(app.view.state.tr.setSelection(TextSelection.create(app.view.state.doc, at('פסקה רגילה').pos + 2)))
o.keyRuns = [handleKey(app.view, stroke('8')), at('פסקה רגילה').n.attrs.style, shortcutMap()['Mod-Alt-8']]
app.view.dispatch(app.view.state.tr.setNodeAttribute(at('פסקה רגילה').pos, 'style', null))

// שני המנועים מציגים את אותו עיצוב
for (const engine of ['lines', 'book']) {
  app.prefs.layoutEngine = engine
  app.ui.setView('split')
  app.ui.requestLayout?.()
  live().title = 'סגנונות ' + engine
  const { editorHooks } = await import('ky/src/ctx/editor.js')
  editorHooks.metaChanged()
  await wait(1500)
  const pane = document.querySelector('.pages-pane'),
    h = pane.querySelector('h2'),
    q = pane.querySelector('p.st-summary')
  o[engine] = {
    heading: h && css(h, 'fontWeight', 'fontStyle'),
    para: q && css(q, 'fontWeight', 'textDecorationLine', 'borderTopStyle'),
    label: h?.querySelector('.hnum')?.textContent
  }
}

// דפי הכתיבה: הכותרת הראשונה יורדת, ורק היא
app.ui.setView('write')
app.ui.writeLayout('pages')
live().styles.heading[1].dropTop = 40
;(await import('ky/src/ctx/editor.js')).editorHooks.metaChanged()
await wait(900)
o.pagesDrop = [...app.view.dom.querySelectorAll('h1,h2')].filter(h => h.classList.contains('opens-low')).length
o.dropMm = Math.round(parseFloat(getComputedStyle(app.view.dom.querySelector('h1')).marginTop) / MM)

// החלון של "התאמה אישית" מהסרגל
let closed = false
headingNumberDialog(3, () => (closed = true))
put('לפני המספר', 'פרק')
o.dialog = dlg().querySelector('.style-specimen').textContent
press('ביטול')
await wait(50)
o.dialogCancel = [closed, live().styles.heading[3].num]

// Word
live().layout.body.vAlign = 'center'
const blob = exportDOCX(app.view.state.doc, live(), {}).blob
const zip = zipParts(await blob.arrayBuffer()),
  xml = async name => new XMLSerializer().serializeToString(await zip(name)),
  body = await xml('word/document.xml'),
  styles = await xml('word/styles.xml')
const block = text => body.match(/<w:p>.*?<\/w:p>/gs).find(x => x.includes(text)) || ''
const h2Style = styles.match(/<w:style [^>]*w:styleId="Heading2".*?<\/w:style>/s)[0]
o.word = {
  align: /<w:vAlign w:val="center"\/>/.test(body),
  drop: block('שער').match(/w:before="(\d+)"/)?.[1],
  heading: {
    bold: /<w:b\/>/.test(block('דבר 1')),
    italic: /<w:i\/>/.test(block('דבר 1')),
    text: block('דבר 1').includes("סימן א':")
  },
  style: { bold: /<w:b\/>/.test(h2Style), italic: /<w:i\/>/.test(h2Style), line: /w:line="356"/.test(h2Style) },
  para: ['<w:b/>', '<w:u w:val="single"/>', '<w:pBdr>'].map(x => block('סגנון').includes(x)),
  plain: /<w:b\/>|<w:i\/>|<w:u |<w:pBdr>/.test(block('רגילה'))
}
return o
