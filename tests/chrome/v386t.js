// טבלאות במצב Word שהעורך לא יכול לפרק לתאים רגילים: טבלה בתוך תא, שורות בהיסט, פקד תוכן סביב תא ותמונה בתא.
// הטבלה החיצונית נשארת טבלה לעריכה, והשאר נשמר כמו במקור – בלי שינוי, אחרי עריכה לידו ואחרי עריכת הטקסט שלו
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')
const { zipParts, readDocx } = await import('ky/src/io/docx.js')
const { writeWordDocx } = await import('ky/src/word/wordmode.js')
const { schema } = await import('ky/src/doc/schema.js')
const { zipSync, strToU8 } = await import('fflate')
const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
const wait = ms => new Promise(r => setTimeout(r, ms))
const src = Uint8Array.from(atob(window.FIX['pydocx.docx']), c => c.charCodeAt(0))
const p = (t, props = '') => `<w:p>${props}<w:r><w:t>${t}</w:t></w:r></w:p>`
const tc = (inner, props = '') => `<w:tc><w:tcPr><w:tcW w:w="2000" w:type="dxa"/>${props}</w:tcPr>${inner}</w:tc>`
const tbl = (rows, cols = 2) =>
  '<w:tbl><w:tblPr><w:bidiVisual/><w:tblW w:w="4000" w:type="dxa"/><w:tblBorders><w:top w:val="double" w:sz="8" w:space="0" w:color="FF0000"/></w:tblBorders></w:tblPr>' +
  `<w:tblGrid>${'<w:gridCol w:w="2000"/>'.repeat(cols)}</w:tblGrid>${rows.join('')}</w:tbl>`
const tr = (cells, props = '') => `<w:tr>${props ? `<w:trPr>${props}</w:trPr>` : ''}${cells.join('')}</w:tr>`
const inner = tbl([tr([tc(p('פנימי א')), tc(p('פנימי ב'))]), tr([tc(p('פנימי ג')), tc(p('פנימי ד'))])])
const body =
  p('לפני') +
  tbl([tr([tc(p('חיצוני א')), tc(p('בתא') + inner + p('אחרי הפנימית'))]), tr([tc(p('חיצוני ב')), tc(p('חיצוני ג'))])]) +
  p('בין') +
  tbl([tr([tc(p('היסט'))], '<w:gridBefore w:val="1"/>'), tr([tc(p('שמאל')), tc(p('ימין'))])]) +
  p('בין לבין') +
  tbl([
    tr([
      `<w:sdt><w:sdtPr><w:tag w:val="field"/></w:sdtPr><w:sdtContent>${tc(p('בפקד'))}</w:sdtContent></w:sdt>`,
      tc(p('רגיל'))
    ])
  ]) +
  p('אחרי')
const text = new TextDecoder()
const xmlOf = async bytes =>
  text.decode(
    await zipParts(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength))('word/document.xml', true)
  )
// מבנה הגוף: פסקאות לפי הטקסט, וטבלאות לפי שורות ותאים, בכל עומק
const shape = xml => {
  const dom = new DOMParser().parseFromString(xml, 'application/xml')
  const walk = parent =>
    [...parent.children].flatMap(n => {
      if (n.localName === 'p')
        return [n.textContent.trim() + (n.getElementsByTagNameNS(W, 'drawing').length ? '[תמונה]' : '')]
      if (n.localName === 'tbl') return [{ table: walk(n) }]
      if (n.localName === 'tr') return [walk(n)]
      if (n.localName === 'tc') return [walk(n)]
      if (n.localName === 'sdt') return [{ sdt: walk(n) }]
      return n.localName === 'sdtContent' ? walk(n) : []
    })
  return {
    bad: dom.getElementsByTagName('parsererror').length,
    body: walk(dom.getElementsByTagNameNS(W, 'body')[0]),
    double: xml.split('w:val="double"').length - 1,
    // תא ב־Word חייב להסתיים בפסקה
    endsWithP: [...dom.getElementsByTagNameNS(W, 'tc')].every(c => c.lastElementChild.localName === 'p')
  }
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const save = async tab => shape(await xmlOf((await writeWordDocx(app.view.state.doc, app.meta, tab.wordPkg)).bytes))
const withBody = async xml => {
  const read = zipParts(src.buffer.slice(0)),
    files = {}
  for (const name of read.names()) if (!name.endsWith('/')) files[name] = await read(name, true)
  const old = text.decode(files['word/document.xml'])
  const at = old.indexOf('<w:body>') + 8
  files['word/document.xml'] = strToU8(old.slice(0, at) + xml + old.slice(old.lastIndexOf('<w:sectPr')))
  return zipSync(files)
}
const find = test => {
  let at = null
  app.view.state.doc.descendants((n, pos) => {
    if (at == null && test(n)) at = pos
    return at == null
  })
  return at
}
const out = {}
const bytes = await withBody(body)
const before = shape(await xmlOf(bytes))
let tab = await F.openWord(new File([bytes], 'nested.docx'))
await wait(500)
out.source = before
out.warnings = app.meta.word.warnings
const kept = await save(tab)
out.unchanged = same(kept, before) || kept
const objects = [...app.view.dom.querySelectorAll('.wo-table')]
out.shown = objects.map(o => [...o.querySelectorAll('.wo-tr')].map(r => [...r.children].map(c => c.textContent)))
out.wide = objects.every(o => o.getBoundingClientRect().width > 40)
// עריכה בתא שליד, הוספת טקסט בפסקה של הטבלה הפנימית, ומחיקת הפסקה האחרונה בתא
const near = find(n => n.isText && n.text === 'חיצוני א')
app.view.dispatch(app.view.state.tr.insertText('חדש ', near))
out.near = (await save(tab)).body[1]
const obj = find(n => n.type.name === 'word_object')
// סוף הפסקה של הטבלה הפנימית: אחרי שתי השורות שלה
const end = obj + 2
if (obj != null) {
  app.view.dispatch(app.view.state.tr.insertText('צמוד', end))
  const last = find(n => n.type.name === 'paragraph' && n.textContent === 'אחרי הפנימית')
  app.view.dispatch(app.view.state.tr.delete(last, last + app.view.state.doc.nodeAt(last).nodeSize))
  out.beside = (await save(tab)).body[1]
  app.view.dispatch(app.view.state.tr.delete(end, end + 4))
  const last2 = await save(tab)
  out.lastInCell = [last2.body[1], last2.endsWithP]
  // לחיצה כפולה – עריכת הטקסט בלי לגעת במבנה
  app.view.dom.querySelector('.wo-table').dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true }))
  await wait(200)
  const fields = [...document.querySelectorAll('.box-runs input')]
  out.fields = fields.map(f => f.value)
  fields[1].value = 'פנימי מתוקן'
  document.querySelector('.dlg-foot .btn.pri').click()
  await wait(200)
  out.shownEdited = app.view.dom.querySelector('.wo-table').textContent
  const edited = await writeWordDocx(app.view.state.doc, app.meta, tab.wordPkg)
  out.edited = shape(await xmlOf(edited.bytes))
  const back = await readDocx(edited.bytes.buffer.slice(0), { word: true })
  out.reopened = []
  back.doc.descendants(n => {
    if (n.type.name === 'word_object') out.reopened.push(n.attrs.label)
  })
}
// מחיקת שורה בטבלה בהיסט, וטקסט בין שורות – הטבלה נחלקת לשתיים עם אותם מאפיינים
if (obj != null) {
  const state = app.view.state
  const at = find(n => n.type.name === 'word_object' && n.attrs.label === 'היסט')
  app.view.dispatch(state.tr.insertText('באמצע', at + 1))
  out.between = (await save(tab)).body.slice(3, 6)
  app.view.dispatch(app.view.state.tr.delete(at, at + 6))
  out.rowDeleted = (await save(tab)).body.slice(3, 5)
}
// המרה לחיבור רושם: הטקסט נשאר, פסקה לכל שורה
await F.convertWord(tab)
await wait(400)
out.converted = []
app.view.state.doc.descendants(n => {
  if (n.isTextblock) out.converted.push(n.textContent)
})
// תמונה בתא נשארת בתא
const pics = shape(await xmlOf(src))
tab = await F.openWord(new File([src], 'pydocx.docx'))
await wait(500)
const savedPics = await save(tab)
const tables = x => x.body.filter(n => n.table)
out.pictures = same(tables(savedPics), tables(pics)) || savedPics.body
// בהמרה התמונה יוצאת אל מתחת לטבלה (תא ברושם מכיל רק פסקאות), והטבלה נשארת שלמה
await F.convertWord(tab)
await wait(400)
out.picturesConverted = []
app.view.state.doc.forEach(n =>
  out.picturesConverted.push(n.type.name === 'table' ? [n.childCount, n.textContent] : n.type.name)
)
return out
