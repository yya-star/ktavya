// מצב תאימות Word. מסמך סינתטי (tests/fixtures/wordmode/make.py) עם סגנונות בשמות משלהם, גופני ערכת נושא,
// מספור מתוך הסגנון, תבליט מגופן סמלים, מסגרת והצללה, סגנונות תו, הערת שוליים, טבלה, סימניה וכותרת עליונה עם שדה.
// פתיחה → המראה (סגנונות ותוויות מספור) → שמירה בלי שינוי = אותה חבילה בדיוק → עריכה + הערה חדשה → שמירה → פתיחה מחדש
// → הגבלת פקודות → המרה לחיבור כתביא → שמירה וטעינה של טיוטה.
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')
const { readDocx, zipParts } = await import('ky/src/io/docx.js')
const { writeWordDocx } = await import('ky/src/word/wordmode.js')
const { runCommand } = await import('ky/src/commands.js')
const { schema } = await import('ky/src/doc/schema.js')
const { serializeTab, parseFile } = await import('ky/src/io/storage.js')
const wait = ms => new Promise(r => setTimeout(r, ms))
const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0))
const src = b64(window.FIXW['wordstyles.docx'])
const parts = async bytes => {
  const r = zipParts(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)),
    d = new TextDecoder(),
    o = {}
  for (const n of r.names()) o[n] = d.decode(await r(n, true))
  return o
}
const out = {}
const tab = await F.openFile(new File([src], 'wordstyles.docx'))
await wait(1500)
out.open = {
  word: !!app.meta.word,
  tabs: app.tabs.length,
  bar: !document.querySelector('.word-bar').classList.contains('hidden'),
  pageView: !!document.querySelector('.ky-doc .pw-w,.pw-page,.pw-w'),
  pagesHandleHidden: document.querySelector('.pages-handle').classList.contains('hidden'),
  docxClass: document.body.classList.contains('word-doc')
}
const blocks = []
app.view.state.doc.forEach(n =>
  blocks.push(
    n.type.name +
      (n.attrs.level ? n.attrs.level : '') +
      ' ' +
      n.attrs.style +
      ' [' +
      (n.attrs.wl || '').split('|')[1] +
      '] ' +
      n.textContent.slice(0, 24)
  )
)
out.blocks = blocks
const cs = sel => {
  const e = document.querySelector(sel)
  if (!e) return null
  const c = getComputedStyle(e)
  return {
    w: c.fontWeight,
    size: c.fontSize,
    bg: c.backgroundColor,
    align: c.textAlign,
    bt: c.borderTopStyle,
    font: c.fontFamily.split(',')[0]
  }
}
out.look = {
  h1: cs('.ky-doc h1'),
  h2: cs('.ky-doc h2'),
  sugya: cs('.ky-doc p.st-w5'),
  bold030: cs('.ky-doc .wc-w030'),
  small050: cs('.ky-doc .wc-w050')
}
out.labels = [...document.querySelectorAll('.ky-doc [data-wl]')]
  .map(e => e.getAttribute('data-wl').trim())
  .filter(Boolean)
out.warnings = app.meta.word.warnings
// שמירה בלי שינוי: כל חלקי החבילה זהים למקור
const t = app.tab
const same = await writeWordDocx(app.view.state.doc, app.meta, t.wordPkg)
const P0 = await parts(src),
  P1 = await parts(same.bytes)
out.unchanged = {
  report: same.report,
  identical: Object.keys(P0).length === Object.keys(P1).length && Object.keys(P0).every(k => P0[k] === P1[k])
}
// עריכה: טקסט בפסקה שלישית, הערת שוליים חדשה בפסקה רביעית (לפני ההערה הקיימת), הדגשה בפסקה האחרונה
const v = app.view
const at = i => {
  let r = null
  v.state.doc.forEach((n, o, k) => {
    if (k === i) r = [o, n]
  })
  return r
}
{
  const [o, n] = at(2)
  v.dispatch(v.state.tr.insertText(' [נוסף] ', o + 1 + n.content.size))
}
{
  const [o] = at(3)
  v.dispatch(v.state.tr.insert(o + 3, schema.nodes.note.create({ id: 'wmN1', sys: 's4' }, schema.text('הערה חדשה'))))
}
{
  const [o, n] = at(app.view.state.doc.childCount - 1)
  v.dispatch(v.state.tr.addMark(o + 1, o + 4, schema.marks.bold.create()))
}
await wait(300)
const ed = await writeWordDocx(app.view.state.doc, app.meta, t.wordPkg)
const P2 = await parts(ed.bytes)
const refs = [...P2['word/document.xml'].matchAll(/<w:footnoteReference\b[^>]*w:id="(\d+)"/g)].map(m => m[1])
const notes = [
  ...P2['word/footnotes.xml'].matchAll(/<w:footnote\b[^>]*w:id="(-?\d+)"[^>]*>([\s\S]*?)<\/w:footnote>/g)
].map(m => m[1] + ':' + m[2].replace(/<[^>]+>/g, '').trim())
out.edited = {
  report: ed.report,
  refs,
  notes,
  stylesSame: P2['word/styles.xml'] === P0['word/styles.xml'],
  headerSame: P2['word/header1.xml'] === P0['word/header1.xml'],
  numberingSame: P2['word/numbering.xml'] === P0['word/numbering.xml'],
  bookmark: /w:name="mark1"/.test(P2['word/document.xml']),
  wellFormed: ['word/document.xml', 'word/footnotes.xml'].every(
    k => !new DOMParser().parseFromString(P2[k], 'application/xml').getElementsByTagName('parsererror').length
  )
}
const re = await readDocx(ed.bytes.buffer.slice(0), { word: true })
const reb = []
re.doc.forEach(n => reb.push(n.textContent.slice(0, 40)))
const ren = []
re.doc.descendants(n => {
  if (n.type.name === 'note') {
    ren.push(n.textContent)
    return false
  }
})
out.reopen = {
  blocks: reb,
  notes: ren,
  bold: (() => {
    let b = false
    re.doc.lastChild.forEach(c => {
      if (c.marks?.some(m => m.type.name === 'bold')) b = true
    })
    return b
  })()
}
// הגבלות
const viewBefore = app.prefs.view
out.gate = {
  viewPages: runCommand('view_pages'),
  noteS1: runCommand('note:s1'),
  listBullet: runCommand('list_bullet'),
  bold: runCommand('mark_bold'),
  view: app.prefs.view === viewBefore
}
document.querySelectorAll('.toast').forEach(x => x.remove())
// טיוטה: נשמרת עם החבילה המקורית ונטענת חזרה כמסמך Word
const ser = JSON.stringify(serializeTab(t, app.view.state))
const back = parseFile(ser)
out.draft = {
  word: !!back.meta.word,
  pkg: back.wordPkg?.b64 === t.wordPkg.b64,
  wnum: !!back.meta.wnum,
  file: back.wordFile
}
// המרה
const n0 = app.tabs.length
app.file.convertWord()
await wait(800)
out.convert = {
  newTab: app.tabs.length - n0,
  word: !!app.meta.word,
  bar: !document.querySelector('.word-bar').classList.contains('hidden'),
  title: app.meta.title,
  stylesKept: !!app.meta.styles.para.w5,
  labels: [...document.querySelectorAll('.ky-doc [data-wl]')].length > 0,
  viewPages: runCommand('view_pages')
}
return out
