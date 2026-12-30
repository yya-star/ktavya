// סגנונות פסקה כמו ב־Word: עדכון לפי הבחירה עם עיצוב תווים, גבולות, הצללה וטאבים; סגנון חדש; שינוי שם, שכפול ומחיקה;
// הכול מהתפריט של כרטיס או שורה, בצעד ביטול אחד, ונשמר בקובץ, בעימוד וב־Word
const { app } = await import('ky/src/ctx.js')
const { runCommand, setStyle } = await import('ky/src/commands.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const { serializeTab, parseFile } = await import('ky/src/io/storage.js')
const { exportDOCX } = await import('ky/src/io/export.js')
const { readDocx, zipParts } = await import('ky/src/io/docx.js')
const { metaFromDocx } = await import('ky/src/io/fileops/open.js')
const { switchTemplate } = await import('ky/src/doc/model.js')
const { layoutDocument } = await import('ky/src/layout/layout.js')
const { TextSelection } = await import('prosemirror-state')
const wait = ms => new Promise(r => setTimeout(r, ms))
await app.file.newDoc('plain')
await wait(500)
const v = app.view,
  o = {}
const mark = (name, attrs) => S.marks[name].create(attrs)
const P = (text, attrs = {}, marks = []) => S.nodes.paragraph.create({ id: newId(), ...attrs }, S.text(text, marks))
const H = (level, text, marks = []) => S.nodes.heading.create({ id: newId(), level }, S.text(text, marks))
const set = nodes => v.dispatch(v.state.tr.replaceWith(0, v.state.doc.content.size, nodes))
const at = i => {
  let pos = 0
  for (let k = 0; k < i; k++) pos += v.state.doc.child(k).nodeSize
  return pos
}
const caret = (i, off = 2) => v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, at(i) + off)))
const direct = i => {
  const n = v.state.doc.child(i)
  return [
    Object.entries(n.attrs)
      .filter(([k, x]) => x != null && k !== 'id' && !(k === 'numbered' && x === true))
      .map(([k, x]) => k + '=' + x)
      .join(' '),
    n.firstChild?.marks.map(m => m.type.name).join(' ') || ''
  ]
}
const css = (i, ...keys) => {
  const c = getComputedStyle(v.nodeDOM(at(i)))
  return keys.map(k => c[k])
}
const para = () => app.meta.styles.para
const dlg = () => [...document.querySelectorAll('.dlg')].at(-1)
const press = label => [...dlg().querySelectorAll('button')].find(b => b.textContent.trim() === label).click()
const menuOf = async target => {
  const r = target.getBoundingClientRect()
  target.dispatchEvent(
    new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.left + 5, clientY: r.top + 5 })
  )
  await wait(60)
  return [...document.querySelectorAll('.menu .mi')]
}
const pick = (items, start) => items.find(x => x.textContent.trim().startsWith(start)).click()

// ---- עדכון הסגנון לפי הפסקה: מאפיינים, גבולות, הצללה, טאבים, והסימונים שעל כל הטקסט ----
const EDGES = 'top=single,1.5,#8a1c1c,2|bottom=double,0.75,#8a1c1c,2'
const fancy = {
  align: 'center',
  indent: 2,
  spaceBefore: 9,
  lineHeight: 1.8,
  edges: EDGES,
  shade: '#fff1b8',
  tabs: '50:center:dot:x'
}
const blue = [
  mark('font', { family: 'David Libre' }),
  mark('size', { pt: 15 }),
  mark('color', { color: '#1d4e89' }),
  mark('italic')
]
set([
  S.nodes.paragraph.create({ id: newId(), ...fancy }, [
    S.text('פסקה מעוצבת ובה ', blue),
    S.text('מילה מודגשת', [...blue, mark('bold')])
  ]),
  P('פסקה רגילה באותו סגנון'),
  P('פסקה בסגנון אחר', { style: 'summary' })
])
caret(0)
await wait(600)
runCommand('style_update')
const taken = st => {
  const { font, size, color, italic, bold, align, indent, spaceBefore, lh, edges, shade, tabs } = st
  return { font, size, color, italic, bold, align, indent, spaceBefore, lh, edges, shade, tabs }
}
o.update = {
  style: taken(para().body),
  direct: [
    direct(0),
    v.state.doc
      .child(0)
      .lastChild.marks.map(m => m.type.name)
      .join()
  ],
  other: css(1, 'fontFamily', 'fontStyle', 'color', 'textAlign', 'backgroundColor', 'borderTopWidth'),
  untouched: para().summary.shade ?? null
}
runCommand('undo')
o.updateUndo = [direct(0)[0].includes('shade'), para().body.shade ?? null, para().body.font]
runCommand('redo')
o.updateRedo = [direct(0)[0], para().body.shade]
// הבחירה כבר כמו הסגנון – אין מה לעדכן, ואין צעד ביטול
const before = v.state
runCommand('style_update')
o.nothingToDo = v.state === before

// ---- שמירה ופתיחה, Word ובחזרה, ושני מנועי העימוד ----
const again = parseFile(JSON.stringify(serializeTab(app.tab)))
o.saved = [again.copyOnly, JSON.stringify(again.meta.styles.para.body) === JSON.stringify(para().body)]
const bytes = new Uint8Array(await exportDOCX(v.state.doc, app.meta, {}).blob.arrayBuffer())
const xml = new TextDecoder().decode(await zipParts(bytes.buffer)('word/document.xml', true))
const plain = /<w:p>(?:(?!<\/w:p>).)*פסקה רגילה באותו סגנון.*?<\/w:p>/s.exec(xml)[0]
o.docx = [/<w:pBdr>.*?<\/w:pBdr>/.exec(plain)?.[0], /w:fill="(\w+)"/.exec(plain)?.[1], /<w:tab [^>]*>/.exec(plain)?.[0]]
const back = metaFromDocx('x', await readDocx(bytes.buffer), false)
o.docxBack = taken(back.styles.para.body)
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
  // שתי הפסקאות באותו סגנון הן מסגרת אחת: הקו העליון רק בראשונה והתחתון רק באחרונה
  o[name] = [...out.querySelectorAll('p.blk')].slice(0, 2).map(e => {
    const c = getComputedStyle(e)
    return [c.fontFamily.split(',')[0], c.borderTopStyle, c.borderBottomStyle, c.backgroundColor]
  })
}
app.prefs.layoutEngine = engine
measure.remove()
out.remove()

// ---- כותרת: גם הצבע שבסגנון שלה מוצג, ורק המילים המסומנות קובעות כשיש בחירה ----
await wait(600)
set([
  H(2, 'כותרת צבעונית', [mark('color', { color: '#a33a52' }), mark('size', { pt: 21 })]),
  H(2, 'כותרת שנייה'),
  P('סוף')
])
caret(0)
runCommand('style_update')
o.heading = [app.meta.styles.heading[2].color, app.meta.styles.heading[2].size, direct(0), css(1, 'color', 'fontSize')]

// ---- סגנון חדש: חלון עם שם ותצוגה מקדימה, והפסקה עוברת לסגנון ----
set([
  P('טקסט אדום ונטוי', { align: 'left', shade: '#eeeeee' }, [mark('color', { color: '#8a1c1c' }), mark('italic')]),
  P('עוד')
])
caret(0)
runCommand('style_new')
await wait(250)
const name = () => dlg().querySelector('[aria-label="שם הסגנון"]')
const shown = getComputedStyle(dlg().querySelector('.style-specimen .style-preview-text'))
o.newDialog = [dlg().querySelector('.style-specimen').textContent, shown.color, shown.fontStyle, shown.backgroundColor]
name().value = 'גוף'
press('יצירה')
o.nameTaken = dlg().querySelector('.sn-problem').textContent
name().value = 'אזהרה'
press('יצירה')
await wait(100)
const made = v.state.doc.child(0).attrs.style
o.made = [taken(para()[made]), direct(0)[0].replace(made, '*'), direct(0)[1], para()[made].next === made]
// "עוד…" יוצר ופותח את העורך המלא
caret(1)
runCommand('style_new')
await wait(250)
name().value = 'שני'
press('עוד…')
await wait(150)
o.more = [
  dlg()?.querySelector('h2,h3,.dlg-title,.dlg-head')?.textContent.replace('✕', '').trim(),
  !!dlg()?.querySelector('.style-ed')
]
press('ביטול')
await wait(80)

// ---- התפריט של כרטיס בגלריה: כל הפעולות, ומה שאין בסגנון מובנה ----
runCommand('style_body')
await wait(200)
const closeGallery = async () => {
  document.querySelector('.menu')?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
  document.querySelector('.sg-pop input')?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
  await wait(60)
}
const openGallery = async () => {
  await closeGallery()
  document.querySelector('.ribbon .sg .sg-nav:last-child').click()
  await wait(80)
}
const cardOf = id => document.querySelector(`.sg-pop [data-style="${id}"]`)
await openGallery()
const items = await menuOf(cardOf(made))
o.menu = items.map(x => x.textContent.trim())
pick(items, 'שינוי שם')
await wait(80)
dlg().querySelector('input').value = 'אזהרה חשובה'
press('אישור')
await wait(80)
o.renamed = para()[made].name
await openGallery()
pick(await menuOf(cardOf(made)), 'שכפול')
await wait(60)
const copy = Object.keys(para()).find(id => para()[id].name === 'אזהרה חשובה – עותק')
o.copied = [taken(para()[copy]).color === taken(para()[made]).color, para()[copy].next === copy]
await openGallery()
o.builtIn = (await menuOf(cardOf('body'))).map(x => x.textContent.trim()).filter(x => /שם|מחיקה/.test(x))
await closeGallery()

// ---- עדכון סגנון אחר לפי הבחירה: הוא מקבל את כל המראה, והפסקה עוברת אליו ----
runCommand('styles_pane')
await wait(500)
const rowOf = key => document.querySelector(`.sp-row[data-key="${key}"]`)
caret(0)
setStyle(made)
caret(0)
await wait(100)
pick(await menuOf(rowOf('p:summary')), 'עדכון הסגנון')
await wait(100)
o.otherStyle = [v.state.doc.child(0).attrs.style, para().summary.color, para().summary.name, para().summary.shade]
runCommand('undo')
o.otherUndo = [v.state.doc.child(0).attrs.style === made, para().summary.color ?? null]

// ---- הסרה מהגלריה: לא בסרגל, אבל נשאר ברשימה המלאה ----
pick(await menuOf(rowOf('p:body')), 'הסרה מגלריית')
await wait(150)
await openGallery()
o.offGallery = [
  para().body.offGallery,
  !!document.querySelector('.ribbon .sg-cards [data-style=body]'),
  !!cardOf('body')
]
await closeGallery()
runCommand('undo')
await wait(100)

// ---- מחיקה: אישור עם מספר הפסקאות, הן חוזרות לסגנון הרגיל, וביטול אחד מחזיר הכול ----
para()[copy].next = made
app.metaChanged()
await wait(1100)
pick(await menuOf(rowOf('p:' + made)), 'מחיקת הסגנון')
await wait(100)
o.confirm = dlg().querySelector('.dlg-body').textContent
press('מחיקה')
await wait(150)
o.deleted = [made in para(), v.state.doc.child(0).attrs.style, para()[copy].next]
await wait(600)
o.paneUpdated = !rowOf('p:' + made)
runCommand('undo')
o.deleteUndo = [made in para(), v.state.doc.child(0).attrs.style === made, para()[copy].next === made]
return o
