// מסמך Word ב"עמודים" שיש בו מקטע לרוחב: העמודים שלו ברוחב, בגובה ובשוליים שלהם, והטקסט, הטבלה וההערה ברוחב של הדף.
// שאר העמודים כמו קודם, גם כשהמקטע לרוחב הוא הראשון או האחרון. הקובץ נשמר כמו שהיה, וחיבור ‎.ktav לא משתנה
const { app } = await import('ky/src/ctx.js')
const { undo } = await import('prosemirror-history')
const { TextSelection } = await import('prosemirror-state')
const { runCommand } = await import('ky/src/commands.js')
const F = await import('ky/src/io/fileops.js')
const { writeWordDocx } = await import('ky/src/word/wordmode.js')
const { standardPrint } = await import('ky/src/ui/pages/standardprint.js')
const { zipParts } = await import('ky/src/io/docx/parts.js')
const { zipSync, strToU8 } = await import('fflate')
const wait = ms => new Promise(r => setTimeout(r, ms))
const pw = app.pageWrite,
  o = {}
const bytesOf = b64 => Uint8Array.from(atob(b64), c => c.charCodeAt(0))
const source = zipParts(bytesOf(window.FIXW['parted.docx']).buffer),
  files = {}
for (const name of source.names()) files[name] = await source(name, true)
const main = new TextDecoder().decode(files['word/document.xml'])
const words = n => 'ענן קשת נחל סלע '.repeat(n).trim()
const para = (text, ppr = '') =>
  `<w:p><w:pPr><w:bidi/>${ppr}</w:pPr><w:r><w:rPr><w:rtl/></w:rPr><w:t>${text}</w:t></w:r></w:p>`
const TALL = [11906, 16838],
  WIDE = [16838, 11906]
const sect = ([w, h], side = 1440, type = '') =>
  `<w:sectPr>${type && `<w:type w:val="${type}"/>`}<w:pgSz w:w="${w}" w:h="${h}"/><w:pgMar w:top="1440" w:right="${side}" w:bottom="1440" w:left="${side}" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr>`
const cell = `<w:tc><w:tcPr><w:tcW w:w="1000" w:type="pct"/></w:tcPr>${para('תא')}</w:tc>`
const table = `<w:tbl><w:tblPr><w:bidiVisual/><w:tblW w:w="5000" w:type="pct"/></w:tblPr><w:tblGrid><w:gridCol/><w:gridCol/></w:tblGrid>${`<w:tr>${cell}${cell}</w:tr>`.repeat(3)}</w:tbl>`
const settled = async () => {
  await document.fonts.ready
  for (let i = 0, last = ''; i < 50; i++) {
    await wait(100)
    const now = pw.pages.map(g => g.uid).join()
    if (i > 5 && now === last) return
    last = now
  }
}
const open = async (body, last) => {
  const bytes = zipSync({
    ...files,
    'word/document.xml': strToU8(main.replace(/(<w:body>)[\s\S]*(<\/w:body>)/, (_, a, z) => a + body + last + z))
  })
  await F.openWord(new File([bytes], 'מסמך.docx'))
  await settled()
  return bytes
}
const ratio = () => pw.ratio()
/** הגיליונות: רוחב וגובה במ״מ, וכמה הם יוצאים מהדף בכל צד */
const mm = v => Math.round((v / ratio() / 96) * 25.4)
const sheets = () => {
  const paper = pw.paper.getBoundingClientRect(),
    rects = [...document.querySelectorAll('.pw-sheet')].map(s => s.getBoundingClientRect())
  if (!rects.length) return pw.pages.map(() => [mm(paper.width), 'בלי גיליון'])
  return rects.map(r => [mm(r.width), mm(r.height), mm(paper.left - r.left), mm(r.right - paper.right)])
}
/** המרחק של הטקסט משני צדי הגיליון, במ״מ @param {string} start @param {number} k */
const inside = (start, k) => {
  const sheet = (document.querySelectorAll('.pw-sheet')[k] || pw.paper).getBoundingClientRect(),
    node = [...app.view.dom.children].find(n => !n.matches('.pw-w') && n.textContent.startsWith(start)),
    r = node.getBoundingClientRect()
  return [mm(r.left - sheet.left), mm(sheet.right - r.right)]
}
/** כל עמוד בגובה הדף שלו, עד סטייה של שורה (סוף של טבלה) */
const exact = () =>
  pw.pages.every((pg, k) => {
    const end = pw.pageEls.get(pg.uid).foot.getBoundingClientRect().bottom,
      want = (pg.g || pw.geom()).H
    return Math.abs((end - pw.pageTop(k)) / ratio() - want) < 16
  })
const now = () => ({ pages: pw.pages.length, sheets: sheets(), exact: exact() })

// מקטע לרוחב באמצע
const indent = '<w:ind w:start="1440" w:end="720"/>'
const middle =
  para('ראשון ' + words(20), sect(TALL)) +
  para('רחב ' + words(200)) +
  para('מוזח ' + words(30), indent) +
  table +
  para('סוף הרחב', sect(WIDE, 720)) +
  para('אחרון ' + words(20))
const bytes = await open(middle, sect(TALL))
o.middle = {
  ...now(),
  first: inside('ראשון', 0),
  wide: inside('רחב', 1),
  indent: inside('מוזח', 1),
  table: inside('תא', 1)
}
o.last = inside('אחרון', pw.pages.length - 1)
const saved = zipParts((await writeWordDocx(app.view.state.doc, app.tab.meta, app.tab.wordPkg)).bytes.slice().buffer)
o.sameFile =
  new TextDecoder().decode(await saved('word/document.xml', true)) ===
  new TextDecoder().decode(await zipParts(bytes.slice().buffer)('word/document.xml', true))

// הדפסה של דפי הכתיבה: כל גיליון בגודל של הדף שלו, והטקסט באותו מקום
const printed = new Promise(r => {
  window.print = () => {
    const root = document.getElementById('print-root')
    root.style.cssText = 'display:block;position:absolute;top:0;left:0'
    const shells = [...root.querySelectorAll('.standard-print-shell')],
      size = e => ['width', 'height'].map(k => Math.round((e.getBoundingClientRect()[k] / 96) * 25.4))
    r({
      rules: root.querySelector('style').textContent.match(/@page[^{]*/g),
      sheets: shells.map(s => [size(s), getComputedStyle(s).page]),
      wide: (() => {
        const s = shells[1].getBoundingClientRect(),
          q = [...shells[1].querySelectorAll('p')].find(e => e.textContent.startsWith('רחב')).getBoundingClientRect()
        return [q.left - s.left, s.right - q.right].map(v => Math.round((v / 96) * 25.4))
      })()
    })
    root.style.cssText = ''
  }
})
standardPrint()
o.print = await Promise.race([printed, wait(8000).then(() => 'לא הודפס')])
window.dispatchEvent(new Event('afterprint'))

// הערה בעמוד הרחב
const S = app.view.state.schema,
  find = start => {
    let at = -1
    app.view.state.doc.forEach((n, pos) => at < 0 && n.textContent.startsWith(start) && (at = pos))
    return at
  }
const sys = app.meta.systems.find(s => s.role !== 'side').id
app.view.dispatch(app.view.state.tr.insert(find('רחב') + 5, S.nodes.note.create({ id: 'wn', sys }, S.text(words(60)))))
await settled()
const width = e => mm(e.getBoundingClientRect().width)
o.note = [...document.querySelectorAll('.pw-row')].map(width)
o.feet = [...document.querySelectorAll('.pw-foot')].map(width)
o.withNote = exact()
// כתיבה בפסקה רחבה, ומחיקה של סוף המקטע וביטול שלה
app.view.dispatch(app.view.state.tr.insertText('מילה ', find('רחב') + 1))
await settled()
o.typed = [inside('מילה', 1), pw.lastInfo.full]
const end = find('סוף הרחב')
app.view.dispatch(app.view.state.tr.delete(end, end + app.view.state.doc.nodeAt(end).nodeSize))
await settled()
o.removed = now()
undo(app.view.state, app.view.dispatch)
await settled()
o.undone = now()

// המקטע לרוחב ראשון, ואחרון; וגם כשהוא "רציף", כי דף בגודל אחר הוא תמיד עמוד חדש
await open(para('רחב ' + words(20), sect(WIDE)) + para('אחרון'), sect(TALL, 1440, 'continuous'))
o.opens = { ...now(), wide: inside('רחב', 0), last: inside('אחרון', 1) }
await open(para('ראשון', sect(TALL)) + para('רחב ' + words(20)), sect(WIDE))
o.ends = { ...now(), first: inside('ראשון', 0), wide: inside('רחב', 1) }
// בחלון צר אפשר לגלול עד שני הקצוות של הדף הרחב
app.ui.zoomTo(1.5)
await settled()
const pane = pw.ws.editorPane,
  /** הקצה של הדף הרחב נראה אחרי גלילה עד הסוף לאותו צד @param {'left' | 'right'} side */
  reach = side => {
    pane.scrollLeft = side === 'left' ? -1e5 : 1e5
    const s = document.querySelectorAll('.pw-sheet')[1].getBoundingClientRect(),
      r = pane.getBoundingClientRect()
    return [pane.scrollWidth > pane.clientWidth, s[side] >= r.left && s[side] <= r.right]
  }
await open(middle, sect(TALL))
o.reach = [reach('left'), reach('right')]
app.ui.zoomTo(1)
// מעבר מקטע שנוסף ונמחק בתוך המקטע לרוחב, וטורים שנוספו למקטע האחרון: הגדלים מתעדכנים מיד
{
  await open(middle, sect(TALL))
  const at = start =>
      app.view.dispatch(app.view.state.tr.setSelection(TextSelection.create(app.view.state.doc, find(start) + 1))),
    did = async act => {
      act()
      await settled()
      return now()
    }
  at('מוזח')
  o.added = await did(() => runCommand('section_next'))
  o.deleted = await did(() => {
    const back = new KeyboardEvent('keydown', { key: 'Backspace', code: 'Backspace', keyCode: 8, bubbles: true })
    app.view.someProp('handleKeyDown', f => f(app.view, back))
  })
  at('אחרון')
  o.cols = await did(() => runCommand('doc_cols_2'))
  o.colsUndone = await did(() => undo(app.view.state, app.view.dispatch))
}
// מסמך שכל הדפים שלו באותו גודל
await open(para('ראשון', sect(TALL)) + para('אחרון'), sect(TALL))
o.plain = { pages: pw.pages.length, sheets: document.querySelectorAll('.pw-sheet').length, sized: pw.sized }
o.errors = app.errors.map(e => String(e.message || e))
return o
