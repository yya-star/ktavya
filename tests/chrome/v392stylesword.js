// סגנונות בקובץ Word שנפתח לעריכה: עדכון סגנון כותב רק את מה שהשתנה ומשאיר את רמת המתאר, המספור והגופן הלועזי;
// סגנון חדש, שינוי שם, העתקה מ־Word לחיבור רושם וממנו, והפקודות שאינן שייכות למסמך Word
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')
const { runCommand } = await import('ky/src/commands.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { zipParts } = await import('ky/src/io/docx.js')
const { writeWordDocx, WORD_OFF } = await import('ky/src/word/wordmode.js')
const { copyRows, copyStyles, metaOfFile } = await import('ky/src/ui/dialogs/organizer.js')
const { zipSync, strToU8 } = await import('fflate')
const { TextSelection } = await import('prosemirror-state')
const wait = ms => new Promise(r => setTimeout(r, ms))
const o = {}
const part = zipParts(Uint8Array.from(atob(window.FIXW['wordstyles.docx']), c => c.charCodeAt(0)).buffer),
  files = {}
for (const name of part.names()) files[name] = await part(name, true)
const text = bytes => new TextDecoder().decode(bytes)

// סגנונות שאנחנו מכירים: כותרת עם מתאר, מספור וגופן לועזי משלה, וסגנון עם קו משולש
const HEAD =
  '<w:style w:type="paragraph" w:styleId="KyHead"><w:name w:val="heading 2"/><w:basedOn w:val="a"/><w:next w:val="a"/><w:qFormat/>' +
  '<w:pPr><w:keepNext/><w:numPr><w:ilvl w:val="0"/><w:numId w:val="0"/></w:numPr><w:bidi/><w:spacing w:before="240" w:after="60"/><w:outlineLvl w:val="1"/></w:pPr>' +
  '<w:rPr><w:rFonts w:ascii="Cambria" w:hAnsi="Cambria" w:cs="David"/><w:b/><w:bCs/><w:sz w:val="30"/><w:szCs w:val="32"/><w:lang w:bidi="he-IL"/></w:rPr></w:style>'
const BOX =
  '<w:style w:type="paragraph" w:customStyle="1" w:styleId="KyBox"><w:name w:val="מסגרת"/><w:basedOn w:val="a"/>' +
  '<w:pPr><w:pBdr><w:top w:val="triple" w:sz="4" w:space="1" w:color="FF0000"/></w:pBdr><w:shd w:val="pct20" w:color="auto" w:fill="DDEEFF"/></w:pPr><w:rPr><w:i/><w:iCs/><w:emboss/></w:rPr></w:style>'
files['word/styles.xml'] = strToU8(
  text(files['word/styles.xml'])
    .replace(/<w:style\b[^>]*>(?:(?!<\/w:style>).)*<w:name w:val="heading 2"\/>.*?<\/w:style>/s, '')
    .replace('</w:styles>', HEAD + BOX + '</w:styles>')
)
const para = (style, t) =>
  `<w:p><w:pPr><w:pStyle w:val="${style}"/></w:pPr><w:r><w:rPr><w:rtl/></w:rPr><w:t>${t}</w:t></w:r></w:p>`
files['word/document.xml'] = strToU8(
  text(files['word/document.xml']).replace(
    /<w:body>.*?(<w:sectPr\b)/s,
    (_, sect) =>
      '<w:body>' +
      para('KyHead', 'כותרת') +
      para('KyHead', 'כותרת שנייה') +
      para('KyBox', 'במסגרת') +
      para('a', 'רגיל') +
      sect
  )
)
const original = zipSync(files)
await F.openFile(new File([original], 'styles.docx'))
await wait(1500)
const v = app.view
o.word = !!app.meta.word
const at = i => {
  let pos = 0
  for (let k = 0; k < i; k++) pos += v.state.doc.child(k).nodeSize
  return pos
}
const caret = i => v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, at(i) + 2)))
const save = async () => {
  const got = await writeWordDocx(v.state.doc, app.meta, app.tab.wordPkg)
  const read = zipParts(got.bytes.buffer.slice(got.bytes.byteOffset, got.bytes.byteOffset + got.bytes.byteLength))
  return {
    styles: text(await read('word/styles.xml', true)),
    doc: text(await read('word/document.xml', true)),
    report: got.report
  }
}
const styleXml = (xml, id) => new RegExp(`<w:style\\b[^>]*w:styleId="${id}".*?</w:style>`, 's').exec(xml)?.[0]
const styleId = i => v.state.doc.child(i).attrs.style
o.untouched = (await save()).styles === text(files['word/styles.xml'])

// ---- עדכון סגנון הכותרת: צבע, יישור ורווח. כל השאר נשאר בלשון הקובץ ----
const format = (i, attrs, ...marks) => {
  const n = v.state.doc.child(i),
    tr = v.state.tr.setNodeMarkup(at(i), null, { ...n.attrs, ...attrs })
  for (const m of marks) tr.addMark(at(i) + 1, at(i) + 1 + n.content.size, m)
  v.dispatch(tr)
  caret(i)
}
format(0, { align: 'center', spaceBefore: 6 }, S.marks.color.create({ color: '#7b2036' }))
runCommand('style_update')
let out = await save()
o.heading = styleXml(out.styles, 'KyHead')
o.headingBlocks = [out.report.kept, /<w:color/.test(out.doc)]
o.shown = getComputedStyle(v.nodeDOM(at(1))).color

// ---- סגנון שהגבול שלו נדיר: כל עוד הגבול לא נקבע ברושם הוא נשאר כמו במקור ----
format(2, {}, S.marks.size.create({ pt: 17 }))
runCommand('style_update')
o.keptBorder = styleXml((await save()).styles, 'KyBox')
format(2, { edges: 'bottom=single,1,#0000ff,2', shade: '#ffeecc' })
runCommand('style_update')
o.newBorder = /<w:pPr>.*<\/w:pPr>/.exec(styleXml((await save()).styles, 'KyBox'))[0]

// ---- סגנון חדש ----
format(3, { align: 'center' }, S.marks.bold.create())
runCommand('style_new')
await wait(250)
const dlg = () => [...document.querySelectorAll('.dlg')].at(-1)
dlg().querySelector('[aria-label="שם הסגנון"]').value = 'סגנון שלי'
;[...dlg().querySelectorAll('button')].find(b => b.textContent === 'יצירה').click()
await wait(100)
const id = styleId(3)
out = await save()
const made = styleXml(out.styles, 'Ktavya' + id)
o.made = [made.replaceAll(id, '*'), out.doc.includes(`<w:pStyle w:val="Ktavya${id}"/>`)]
const { isOwnStyle } = await import('ky/src/doc/stylebook.js')
o.own = [isOwnStyle(app.meta, id), isOwnStyle(app.meta, 'KyBox'), isOwnStyle(app.meta, styleId(0))]

// ---- פקודות שאינן שייכות לקובץ Word ----
o.off = [
  'style_set_classic',
  'style_set_save',
  'theme_color_blue',
  'theme_fonts',
  'doc_spacing_double',
  'design_default'
].map(x => WORD_OFF.has(x))
document.querySelector('.rtab[data-tab=design]').click()
await wait(200)
o.galleryOff = document.querySelector('.ribbon .dset-card').disabled

// ---- העתקה מחיבור רושם אל קובץ Word, ומקובץ Word (בלי לפתוח אותו) לחיבור רושם ----
const { newDocMeta } = await import('ky/src/doc/model.js')
const from = newDocMeta('מקור')
from.styles.para.ux = {
  ...from.styles.para.body,
  name: 'מיובא',
  edges: 'top=single,1,#00aa00,2',
  shade: '#eeffee',
  italic: true
}
const rows = copyRows(from)
o.rowsToWord = rows.some(r => r.kind !== 'para')
copyStyles(
  from,
  rows.filter(r => r.key === 'ux'),
  false
)
const added = Object.entries(app.meta.styles.para).find(([, st]) => st.name === 'מיובא')
o.toWord = styleXml((await save()).styles, 'Ktavya' + added[0]).replaceAll(added[0], '*')
await app.file.newDoc('plain')
await wait(500)
const word = await metaOfFile(new File([original], 'styles.docx'))
copyStyles(
  word,
  copyRows(word).filter(r => ['מסגרת', 'כותרת 2'].includes(r.name) && r.kind === 'para'),
  false
)
o.fromWord = Object.values(app.meta.styles.para)
  .filter(st => ['מסגרת', 'כותרת 2'].includes(st.name))
  .map(({ next, ...st }) => st)
runCommand('undo')
o.undo = Object.values(app.meta.styles.para).some(st => st.name === 'מסגרת')
return o
