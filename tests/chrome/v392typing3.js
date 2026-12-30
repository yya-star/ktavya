// מסגרת, הצללה, מתאר וצל לטקסט: מראה בלי שינוי רוחב, שמירה, העתקה, Word בשני המצבים; מקף אופציונלי בעימוד ובקובץ Word;
// חלון הגופן וקביעת גופן ברירת מחדל
const { app } = await import('ky/src/ctx.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { runCommand } = await import('ky/src/commands.js')
const { userPrefs } = await import('ky/src/ctx/prefs.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { exportDOCX } = await import('ky/src/io/export/docx.js')
const { exportHTML } = await import('ky/src/io/export/text.js')
const { zipParts, readDocx } = await import('ky/src/io/docx.js')
const { writeWordDocx } = await import('ky/src/word/wordmode.js')
const { serializeTab, parseFile } = await import('ky/src/io/storage.js')
const { layoutDocument } = await import('ky/src/layout/layout.js')
const { DOMSerializer, DOMParser: PMParser } = await import('prosemirror-model')
const { TextSelection } = await import('prosemirror-state')
const F = await import('ky/src/io/fileops.js')
const { zipSync, strToU8 } = await import('fflate')
const w = ms => new Promise(r => setTimeout(r, ms))
const until = async f => {
  for (let i = 0; i < 60; i++) {
    const got = f()
    if (got) return got
    await w(50)
  }
  return null
}
await app.file.newDoc('plain')
await w(400)
let v = app.view
const out = {},
  M = S.marks
const para = content => S.nodes.paragraph.create({}, typeof content === 'string' ? S.text(content) : content)
const setDoc = (...paras) => {
  v.dispatch(v.state.tr.replaceWith(0, v.state.doc.content.size, paras.map(para)))
  v.focus()
}
const select = (from, to) => v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, from, to)))
const FX = ['textborder', 'textshade', 'textoutline', 'textshadow']
const attrsOf = m =>
  Object.values(m.attrs)
    .filter(x => x != null)
    .join(' ')
const runs = doc => {
  const got = []
  doc.descendants(n => {
    const list =
      n.isText && n.marks.filter(m => FX.includes(m.type.name)).map(m => (m.type.name + ' ' + attrsOf(m)).trim())
    if (list && list.length) got.push([n.text, ...list])
  })
  return got
}

// ----- פקודות: הפעלה, כיבוי וביטול; הרוחב של המילה לא משתנה -----
const WORDS = 'אחת שתיים שלוש'
setDoc(WORDS)
const width = () => {
  const r = document.createRange(),
    p = v.dom.querySelector('p')
  r.selectNodeContents(p)
  return Math.round(
    [...r.getClientRects()].reduce((a, q) => Math.max(a, q.right), 0) -
      Math.min(...[...r.getClientRects()].map(q => q.left))
  )
}
const plainWidth = width()
select(5, 10)
for (const id of ['text_border', 'text_shade', 'mark_textoutline', 'mark_textshadow']) runCommand(id)
out.marks = { set: runs(v.state.doc), sameWidth: width() === plainWidth }
const styleOf = (root, name) => {
  const e = root.querySelector('[data-' + name + ']'),
    s = e && getComputedStyle(e)
  return s && { box: s.outlineStyle, back: s.backgroundColor, fill: s.webkitTextFillColor, shadow: s.textShadow }
}
out.marks.look = {
  ...styleOf(v.dom, 'tbox'),
  back: styleOf(v.dom, 'tshade').back,
  ...{ fill: styleOf(v.dom, 'toutline').fill, shadow: styleOf(v.dom, 'tshadow').shadow }
}
runCommand('mark_textshadow')
runCommand('undo')
runCommand('undo')
out.marks.undo = runs(v.state.doc)[0].length - 1

// ----- התפריט: צבע, סוג ועובי; שינוי אחד משאיר את האחרים -----
document.querySelector('.rtab[data-tab=home]').click()
await w(300)
const pickIn = async (...path) => {
  document.querySelector('[data-tool=textfx]').click()
  for (const [i, label] of path.entries()) {
    const menu = await until(() => [...document.querySelectorAll('.menu')][i])
    ;[...menu.querySelectorAll('.mi')].find(r => r.querySelector('.mi-label')?.textContent === label).click()
    await w(30)
  }
}
select(5, 10)
await pickIn('סוג הגבול', 'קו כפול')
await pickIn('סוג הגבול', 'עובי 1.5 נק׳')
await pickIn('צבע ההצללה', 'ירוק בהיר')
out.marks.menu = runs(v.state.doc)
runCommand('clear_format')
out.marks.cleared = runs(v.state.doc)
runCommand('undo')

// ----- שמירה, העתקה, HTML -----
const variety = [
  S.text('רגיל '),
  S.text('קו', [M.textborder.create({ kind: 'dashed', pt: 2.25, color: '#8a1c1c' })]),
  S.text(' '),
  S.text('רקע', [M.textshade.create({ color: '#fff1b8' }), M.bold.create()]),
  S.text(' '),
  S.text('מתאר', [M.textoutline.create()]),
  S.text(' '),
  S.text('צל', [M.textshadow.create()]),
  S.text(' '),
  S.text('הכול', [
    M.textborder.create({ kind: 'double' }),
    M.textshade.create({ color: '#dceaf7' }),
    M.textoutline.create(),
    M.textshadow.create()
  ])
]
setDoc(variety)
const want = JSON.stringify(runs(v.state.doc))
const same = doc => JSON.stringify(runs(doc)) === want
const saved = parseFile(JSON.stringify(serializeTab(app.tab, v.state)))
const box = document.createElement('div')
box.append(DOMSerializer.fromSchema(S).serializeFragment(v.state.doc.content))
out.keep = {
  runs: JSON.parse(want),
  file: same(S.nodeFromJSON(saved.doc.toJSON ? saved.doc.toJSON() : saved.doc)),
  copy: same(PMParser.fromSchema(S).parse(box)),
  badColor: (() => {
    box.innerHTML = '<p><span data-tbox="x;y" data-tboxc="red;}" data-tboxw="900">א</span></p>'
    return runs(PMParser.fromSchema(S).parse(box))
  })(),
  html: /outline: ?2\.25pt dashed/.test(exportHTML(v.state.doc, app.meta))
}

// ----- Word במצב רגיל -----
const decode = b => new TextDecoder().decode(b)
const documentOf = async bytes => {
  const b = new Uint8Array(bytes)
  return decode(await zipParts(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength))('word/document.xml', true))
}
const xmlOf = async (doc, meta) => {
  const buf = await exportDOCX(doc, meta).blob.arrayBuffer()
  return [await documentOf(buf), buf]
}
const [xml, buf] = await xmlOf(v.state.doc, app.meta)
out.docx = {
  bdr: xml.match(/<w:bdr[^>]*>/g),
  shd: xml.match(/<w:shd[^>]*>/g),
  effects: [xml.match(/<w:outline\/>/g)?.length, xml.match(/<w:shadow\/>/g)?.length],
  // הסדר ש־Word דורש בתוך rPr
  order: /<w:outline\/><w:shadow\/>.*?<w:bdr[^>]*\/><w:shd[^>]*\/>.*?<w:rtl\/>/.test(
    xml.slice(xml.lastIndexOf('<w:outline/>'))
  ),
  back: same((await readDocx(buf)).doc)
}

// ----- מקף אופציונלי ומקף קשיח בקובץ Word -----
setDoc('מילה\u00adארוכה ובין\u2011לאומי\tסוף')
const [hx, hbuf] = await xmlOf(v.state.doc, app.meta)
out.hyphenDocx = {
  elements: [/<w:softHyphen\/>/.test(hx), /<w:noBreakHyphen\/>/.test(hx), /<w:tab\/>/.test(hx)],
  noRaw: !/[\u00ad\u2011]/.test(hx),
  back: (await readDocx(hbuf)).doc.textContent === v.state.doc.textContent
}

// ----- מקף אופציונלי בעימוד: בסוף שורה נראה מקף, באמצע שורה לא, והשורות כמו בדפדפן -----
const measureRoot = document.createElement('div'),
  pagesRoot = document.createElement('div')
for (const e of [measureRoot, pagesRoot]) e.style.cssText = 'position:absolute;top:0;right:0'
document.body.append(measureRoot, pagesRoot)
const long = 'בהתייעצות\u00adמתמשכת ' // מילה ארוכה עם מקום לשבירה
const hyphenDoc = S.nodes.doc.create(null, [
  S.nodes.paragraph.create({ id: 'h1' }, S.text(long.repeat(40))),
  S.nodes.paragraph.create({ id: 'h2', dir: 'ltr' }, S.text('counter\u00adrevolutionary '.repeat(40)))
])
const meta = newDocMeta('מקפים')
const linesOf = async engine => {
  const was = userPrefs.prefs.layoutEngine
  userPrefs.prefs.layoutEngine = engine
  pagesRoot.replaceChildren()
  await layoutDocument(hyphenDoc, meta, measureRoot, pagesRoot)
  userPrefs.prefs.layoutEngine = was
  return pagesRoot
}
await linesOf('lines')
const ln = [...pagesRoot.querySelectorAll('.ln')].map(e => e.textContent)
const cut = ln.filter(t => /-\u200e?$/.test(t))
out.hyphenLines = {
  used: ln.length > 10,
  someBreak: cut.length > 2,
  shownOnlyAtEnd: ln.every(t => !/-/.test(t.replace(/-\u200e?$/, ''))),
  neverHidden: ln.every(t => !/\u00ad$/.test(t.trimEnd()) || t === ln.at(-1)),
  noOverflow: [...pagesRoot.querySelectorAll('.ln')].every(e => e.scrollWidth <= e.clientWidth + 1),
  textKept: ln.join('').replace(/[-\u200e\u00ad\s]/g, '') === hyphenDoc.textContent.replace(/[-\u00ad\s]/g, '')
}
const latin = cut.find(t => /[a-z]-/.test(t))
out.hyphenLines.latin = /[a-z]-\u200e$/.test(latin || '')
await linesOf('book')
const p1 = pagesRoot.querySelector('[data-bid=h1]')
out.hyphenBook = !!p1 && getComputedStyle(p1).hyphens === 'manual'
// האפקטים בעימוד
const fxDoc = S.nodes.doc.create(null, [S.nodes.paragraph.create({ id: 'f1' }, variety)])
pagesRoot.replaceChildren()
await layoutDocument(fxDoc, meta, measureRoot, pagesRoot)
out.pageFx = {
  box: styleOf(pagesRoot, 'tbox').box,
  back: styleOf(pagesRoot, 'tshade').back,
  oneLine: pagesRoot.querySelectorAll('.ln').length
}
measureRoot.remove()
pagesRoot.remove()

// ----- חלון הגופן -----
setDoc(WORDS)
select(1, 4)
runCommand('font_dialog')
const font = await until(() => document.querySelector('.office-font'))
const change = (e, value) => {
  if (typeof value === 'boolean') e.checked = value
  else e.value = value
  e.dispatchEvent(new Event('change', { bubbles: true }))
}
change(font.querySelector('[data-fx=textshadow]'), true)
change(font.querySelector('[aria-label="סוג הגבול"]'), 'dotted')
change(font.querySelector('[aria-label="עובי הגבול"]'), '1')
const sample = [...font.querySelectorAll('.ky-doc span')].at(-1).style
out.font = { preview: [sample.outlineStyle, !!sample.textShadow] }
const press = (name, root) => [...root.querySelectorAll('button')].find(b => b.textContent === name).click()
press('החלה על הבחירה', font)
await w(80)
out.font.applied = runs(v.state.doc)
runCommand('font_dialog')
const again = await until(() => document.querySelector('.office-font'))
out.font.shown = [
  again.querySelector('[data-fx=textshadow]').checked,
  again.querySelector('[aria-label="סוג הגבול"]').value
]

// ----- קביעה כברירת מחדל -----
change(again.querySelector('select'), 'David Libre')
change(again.querySelector('input[type=number]'), '15')
press('קביעה כברירת מחדל…', again)
const ask = await until(() => [...document.querySelectorAll('.dlg')].find(d => d.querySelector('.font-default')))
press('אישור', ask)
await w(150)
const look = m =>
  ['body', 'seif', 'source', 'note'].map(k => [k, m.styles.para[k].font, m.styles.para[k].size].join(' '))
out.setDefault = {
  closed: !document.querySelector('.dlg'),
  doc: look(app.meta),
  rendered: getComputedStyle(v.dom.querySelector('p')).fontFamily.split(',')[0],
  pref: userPrefs.prefs.newDocDesign?.font ?? null
}
runCommand('undo')
out.setDefault.undo = look(app.meta)[0]
runCommand('font_dialog')
const third = await until(() => document.querySelector('.office-font'))
change(third.querySelector('select'), 'David Libre')
press('קביעה כברירת מחדל…', third)
const ask2 = await until(() => [...document.querySelectorAll('.dlg')].find(d => d.querySelector('.font-default')))
ask2.querySelector('[value=all]').checked = true
press('אישור', ask2)
await w(150)
await app.file.newDoc('plain')
await w(400)
out.setDefault.newDoc = look(app.meta)
await app.file.newDoc('gemara')
await w(400)
out.setDefault.torani = look(app.meta)[0]
userPrefs.prefs.newDocDesign = { font: { font: 'א";}body{', size: 900, color: 'red' } }
await app.file.newDoc('plain')
await w(400)
out.setDefault.badPref = look(app.meta)[0]
userPrefs.prefs.newDocDesign = null

// ----- מסמך Word: מה שהיה בקובץ מוצג, אפשר להסיר אותו, ומה שלא מוצג נשמר -----
const NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
const R = (props, t) => `<w:r><w:rPr>${props}</w:rPr>${t}</w:r>`,
  T = t => `<w:t xml:space="preserve">${t}</w:t>`
const files = {},
  part = zipParts(buf)
for (const name of part.names()) files[name] = await part(name, true)
files['word/document.xml'] = strToU8(
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="${NS}"><w:body>` +
    `<w:p><w:pPr><w:bidi/></w:pPr>${R('<w:rtl/>', T('פתיחה '))}${R('<w:bdr w:val="wave" w:sz="6" w:space="0" w:color="FF0000"/><w:shd w:val="pct25" w:color="auto" w:fill="auto"/><w:rtl/>', T('ממוסגר'))}${R('<w:outline/><w:shadow/><w:rtl/>', T(' אפקט'))}${R('<w:emboss/><w:shd w:val="clear" w:color="auto" w:fill="FFFFFF"/><w:rtl/>', T(' תבליט'))}${R('<w:rtl/>', T(' מי') + '<w:softHyphen/>' + T('לה'))}</w:p>` +
    `<w:p><w:pPr><w:bidi/></w:pPr>${R('<w:rtl/>', T('פסקה אחרת'))}</w:p><w:sectPr/></w:body></w:document>`
)
const tab = await F.openWord(new File([zipSync(files)], 'fx.docx'))
await w(400)
v = app.view
const write = async () => {
  const got = await writeWordDocx(v.state.doc, app.meta, tab.wordPkg)
  return [await documentOf(got.bytes), got.report]
}
out.word = { read: runs(v.state.doc), text: v.state.doc.firstChild.textContent.replace('\u00ad', '¬') }
const [clean, report] = await write()
out.word.untouched = [report.rewritten, clean === decode(files['word/document.xml'])]
const at = t => {
  const i = v.state.doc.firstChild.textContent.indexOf(t)
  return [i + 1, i + 1 + t.length]
}
select(...at('ממוסגר'))
runCommand('text_border')
select(...at('תבליט'))
runCommand('mark_bold')
v.dispatch(v.state.tr.insertText('\u2011', at('פתיחה')[1]))
v.dispatch(v.state.tr.insertText('חדשה ', at('אחרת')[0] + v.state.doc.firstChild.nodeSize))
const [edited] = await write()
const runOf = t => (edited.match(/<w:r>.*?<\/w:r>/g) || []).find(r => r.includes(t)) || ''
out.word.edited = {
  borderGone: !/<w:bdr/.test(edited),
  shadeKept: /<w:shd w:val="pct25" w:color="auto" w:fill="auto"\/>/.test(runOf('ממוסגר')),
  embossKept: /<w:b\/>.*<w:emboss\/>.*FFFFFF/.test(runOf('תבליט')),
  effectKept: /<w:outline\/><w:shadow\/>/.test(runOf('אפקט')),
  softHyphen: /<w:softHyphen\/>/.test(edited),
  noBreak: /<w:noBreakHyphen\/>/.test(edited) && !/\u2011/.test(edited)
}
select(...at('פתיחה'))
runCommand('mark_textshadow')
out.word.added = /<w:shadow\/>/.test((await write())[0].match(/<w:r>.*?<\/w:r>/)[0])
return out
