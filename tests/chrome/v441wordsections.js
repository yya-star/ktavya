// מקטעים במסמך Word פתוח: מספר הטורים ומספור העמודים של המקטע שבו הסמן, הוספה ומחיקה של מעבר מקטע וביטול שלהן. מקטעים
// שלא נגעו בהם נשמרים כמו שהם, וכותרת שמקטע ירש מהמקטע שנמחק נכתבת בו
const { zipSync, strToU8 } = await import('fflate')
const { TextSelection } = await import('prosemirror-state')
const { undo, redo } = await import('prosemirror-history')
const { zipParts } = await import('ky/src/io/docx.js')
const { writeWordDocx } = await import('ky/src/word/wordmode.js')
const { commands, runCommand } = await import('ky/src/commands.js')
const { wordRuns } = await import('ky/src/ui/pages/pagewrite/wordcols.js')
const { setWordNumbers } = await import('ky/src/commands/wordsections.js')
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')
const wait = ms => new Promise(r => setTimeout(r, ms))

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
  OFFICE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
  PACKAGE = 'http://schemas.openxmlformats.org/package/2006/'
const p = (text, ppr = '') =>
    `<w:p>${ppr && `<w:pPr>${ppr}</w:pPr>`}<w:r><w:t xml:space="preserve">${text}</w:t></w:r></w:p>`,
  page =
    '<w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/>',
  head = id => `<w:headerReference w:type="default" r:id="rId${id}"/>`,
  change = `<w:sectPrChange w:id="9" w:author="א"><w:sectPr><w:cols w:space="300"/></w:sectPr></w:sectPrChange>`
const MANY =
  p('אחת שתיים שלוש') +
  p(
    'ענן גשם',
    `<w:sectPr>${head(2)}${page}<w:pgNumType w:fmt="hebrew1" w:start="5" w:chapStyle="1"/><w:cols w:space="400"/></w:sectPr>`
  ) +
  p('שלג ברד רוח') +
  p(
    'נחל ים',
    `<w:sectPr>${head(3)}<w:type w:val="continuous"/>${page}<w:cols w:num="2" w:sep="1" w:equalWidth="0"><w:col w:w="3000" w:space="500"/><w:col w:w="5000"/></w:cols><w:docGrid w:linePitch="360"/>${change}</w:sectPr>`
  ) +
  p('עץ פרי') +
  p('חול אבן') +
  `<w:sectPr>${page}<w:cols w:space="708"/><w:titlePg/></w:sectPr>`
const ONE = p('אחת שתיים שלוש') + p('ענן גשם') + `<w:sectPr>${head(2)}${page}<w:pgNumType w:start="5"/></w:sectPr>`

/** סגנון ממוספר: גם הפסקה הריקה שנוספת מקבלת מספר, והמספרים שאחריה משתנים */
const LIST = {
  'word/styles.xml': strToU8(
    `<w:styles xmlns:w="${W}"><w:style w:type="paragraph" w:styleId="L"><w:name w:val="L"/><w:pPr><w:numPr><w:numId w:val="1"/></w:numPr></w:pPr></w:style></w:styles>`
  ),
  'word/numbering.xml': strToU8(
    `<w:numbering xmlns:w="${W}"><w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>`
  )
}
const docx = (body, more = {}) =>
  zipSync({
    '[Content_Types].xml': strToU8(
      `<Types xmlns="${PACKAGE}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>${[2, 3].map(i => `<Override PartName="/word/header${i}.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>`).join('')}</Types>`
    ),
    '_rels/.rels': strToU8(
      `<Relationships xmlns="${PACKAGE}relationships"><Relationship Id="rId1" Type="${OFFICE}/officeDocument" Target="word/document.xml"/></Relationships>`
    ),
    'word/_rels/document.xml.rels': strToU8(
      `<Relationships xmlns="${PACKAGE}relationships">${[2, 3].map(i => `<Relationship Id="rId${i}" Type="${OFFICE}/header" Target="header${i}.xml"/>`).join('')}</Relationships>`
    ),
    ...Object.fromEntries(
      [2, 3].map(i => [`word/header${i}.xml`, strToU8(`<w:hdr xmlns:w="${W}">${p('כותרת ' + i)}</w:hdr>`)])
    ),
    'word/document.xml': strToU8(
      `<w:document xmlns:w="${W}" xmlns:r="${OFFICE}"><w:body>${body}</w:body></w:document>`
    ),
    ...more
  })
const open = async (body, more) => {
  await F.openFile(new File([docx(body, more)], 'מקטעים.docx'))
  await wait(400)
}
/** הפסקאות והמקטעים שבקובץ שנשמר; הדף, ששווה בכולם, מקוצר */
const saved = async () => {
  const { bytes } = await writeWordDocx(app.view.state.doc, app.meta, app.tab.wordPkg),
    xml = new TextDecoder().decode(await zipParts(bytes.slice().buffer)('word/document.xml', true)),
    doc = new DOMParser().parseFromString(xml, 'application/xml')
  if (doc.querySelector('parsererror')) throw Error('קובץ פגום')
  return [...doc.documentElement.firstElementChild.children].map(el => {
    const own =
        el.localName === 'sectPr' ? el : [...el.children].find(c => c.localName === 'pPr')?.querySelector('sectPr'),
      section = own
        ? '[' +
          new XMLSerializer()
            .serializeToString(own)
            .replace(/ xmlns:\w+="[^"]*"/g, '')
            .replace(page, '<דף/>')
            .replace(/^<w:sectPr\/?>|<\/w:sectPr>$/g, '') +
          ']'
        : ''
    return el === own ? section : el.textContent + section
  })
}
/** המקטעים כפי שהעמודים רואים אותם */
const shown = () =>
  wordRuns(app.view.state.doc, app.tab.wordPkg).map(
    r => `${app.view.state.doc.textBetween(r.from, r.to, '/')} ${r.sect.n}${r.next && ' ' + r.next}`
  )
const at = (text, off = 0) => {
  const { view } = app
  let pos = -1
  view.state.doc.descendants((n, q) => {
    if (pos < 0 && n.isTextblock && n.textContent === text) pos = q + 1
  })
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, pos + off)))
}
const key = name => {
  const event = new KeyboardEvent('keydown', {
    key: name,
    code: name,
    keyCode: { Enter: 13, Backspace: 8, Delete: 46 }[name],
    bubbles: true
  })
  app.view.someProp('handleKeyDown', f => f(app.view, event))
}
const lines = () => app.view.state.doc.children.map(n => n.textContent)
const same = async was => JSON.stringify(await saved()) === JSON.stringify(was)
const out = {}

await open(MANY)
const many = await saved()
out.opened = { file: many, shown: shown() }

// טורים ומספור
at('שלג ברד רוח', 3)
out.active = [1, 2, 3].filter(n => commands.get('doc_cols_' + n).active())
runCommand('doc_cols_3')
await wait(50)
out.three = {
  file: await saved(),
  shown: shown(),
  active: [1, 2, 3].filter(n => commands.get('doc_cols_' + n).active())
}
undo(app.view.state, app.view.dispatch)
out.threeUndone = await same(many)
at('עץ פרי')
runCommand('doc_cols_2')
setWordNumbers({ fmt: 'lowerRoman', start: 1 })
await wait(50)
out.last = { file: (await saved()).at(-1), shown: shown() }
undo(app.view.state, app.view.dispatch)
undo(app.view.state, app.view.dispatch)
out.lastUndone = await same(many)
at('אחת שתיים שלוש')
setWordNumbers({ fmt: 'decimal', start: null })
out.noStart = (await saved())[1]
undo(app.view.state, app.view.dispatch)

// החלונות: טורים עם רווח וקו, וצורת המספר. ביטול החלון לא משנה דבר
at('עץ פרי')
runCommand('columns_document')
await wait(300)
{
  const box = [...document.querySelectorAll('.dlg')].at(-1),
    [n, gap] = box.querySelectorAll('input[type=number]'),
    put = (field, value) => {
      field.value = value
      for (const type of ['input', 'change']) field.dispatchEvent(new Event(type, { bubbles: true }))
    }
  out.columnsBox = [n.value, gap.value, box.querySelector('.hint').textContent]
  put(n, 2)
  put(gap, 10)
  box.querySelector('input[type=checkbox]').click()
  box.querySelector('.btn.pri').click()
  out.columnsSet = (await saved()).at(-1)
}
runCommand('pagenum_format')
await wait(300)
{
  const box = [...document.querySelectorAll('.dlg')].at(-1),
    format = box.querySelector('select')
  out.numbersBox = [format.value, box.querySelector('.pn-sample').textContent]
  format.value = 'hebrew1'
  format.dispatchEvent(new Event('change', { bubbles: true }))
  box.querySelectorAll('input[type=radio]')[1].click()
  out.numbersSample = box.querySelector('.pn-sample').textContent
  box.querySelector('.btn.pri').click()
  out.numbersSet = (await saved()).at(-1)
}
undo(app.view.state, app.view.dispatch)
undo(app.view.state, app.view.dispatch)
out.boxesUndone = await same(many)

// מחיקה: המקטע מקבל את המאפיינים של הבא אחריו, וכותרת שהבא ירש נשארת
at('עץ פרי')
key('Backspace')
await wait(50)
out.joined = { file: await saved(), shown: shown() }
undo(app.view.state, app.view.dispatch)
out.joinedUndone = await same(many)
at('ענן גשם', 7)
key('Delete')
out.deleted = { file: (await saved()).slice(0, 3), shown: shown() }
undo(app.view.state, app.view.dispatch)
at('אחת שתיים שלוש', 4)
{
  const { state } = app.view,
    from = state.selection.from
  at('עץ פרי', 3)
  const to = app.view.state.selection.from
  app.view.dispatch(app.view.state.tr.setSelection(TextSelection.create(state.doc, from, to)).deleteSelection())
}
out.cut = { file: await saved(), shown: shown() }
undo(app.view.state, app.view.dispatch)
out.cutUndone = await same(many)

// Enter בסוף המקטע ובאמצע הפסקה שמסיימת אותו, ומחיקה של הפסקה החדשה
for (const off of [7, 4]) {
  at('ענן גשם', off)
  key('Enter')
  out['enter' + off] = (await saved()).slice(1, 3)
  key('Backspace')
  out['enterBack' + off] = { file: (await saved())[1] === many[1], lines: lines().length }
}

// בעקוב אחר שינויים מה שנמחק נשאר במסמך, וגם סוף המקטע שבתוכו. דחייה מחזירה את הקובץ, וקבלה מוחקת גם את סוף המקטע
const ends = async () => (await saved()).map(x => x.replace(/\[.*(rId\d).*\]/, '[$1]').replace(/\[<.*\]/, '[]'))
for (const resolve of ['change_reject_all', 'change_accept_all']) {
  await open(MANY)
  app.meta.settings.track = true
  at('אחת שתיים שלוש', 4)
  const from = app.view.state.selection.from
  at('עץ פרי', 3)
  const { state } = app.view
  app.view.dispatch(state.tr.setSelection(TextSelection.create(state.doc, from, state.selection.from)))
  key('Delete')
  const deleted = await ends()
  at('ענן גשם', 7)
  key('Enter')
  const entered = await ends()
  app.meta.settings.track = false
  const ran = runCommand(resolve)
  await wait(50)
  out[resolve] = { deleted, entered, ran, file: await ends(), shown: shown() }
}

// הוספה של מעבר
await open(ONE)
const one = await saved()
at('אחת שתיים שלוש', 4)
runCommand('section_cont')
await wait(50)
out.added = { file: await saved(), shown: shown(), cursor: app.view.state.selection.$from.parent.textContent }
await wait(700)
app.view.dispatch(app.view.state.tr.insertText('ועוד '))
runCommand('doc_cols_2')
out.addedColumns = { file: await saved(), shown: shown() }
undo(app.view.state, app.view.dispatch)
undo(app.view.state, app.view.dispatch)
undo(app.view.state, app.view.dispatch)
out.addedUndone = await same(one)
redo(app.view.state, app.view.dispatch)
out.again = (await saved()).length
key('Backspace')
out.removed = { file: await saved(), lines: lines() }
for (const [id, text, off] of [
  ['section_next', 'ענן גשם', 7],
  ['section_even', 'ענן גשם', 0],
  ['section_odd', 'ענן גשם', 3]
]) {
  await open(ONE)
  at(text, off)
  runCommand(id)
  out[id] = { file: await saved(), shown: shown() }
}
// בתחילת הפסקה שאחרי סוף מקטע: המקטע שלפניו נשאר במקומו
await open(MANY)
at('שלג ברד רוח')
runCommand('section_next')
out.afterEnd = { file: await ends(), shown: shown() }
// העתקה והדבקה לא מעבירות סוף מקטע: לא באותו מסמך, ולא למסמך אחר, שאין בו הכותרות שהמקטע מפנה אליהן
{
  const clipboardData = new DataTransfer(),
    paste = async () => {
      const { view } = app,
        sections = async () => (await saved()).filter(x => x.includes('[')).length,
        was = await sections()
      view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, view.state.doc.content.size - 1)))
      view.pasteHTML(clipboardData.getData('text/html'))
      return [was, await sections(), view.state.doc.childCount]
    }
  const { state, dom } = app.view
  app.view.dispatch(state.tr.setSelection(TextSelection.create(state.doc, 1, state.doc.content.size - 1)))
  dom.dispatchEvent(new ClipboardEvent('copy', { clipboardData, bubbles: true, cancelable: true }))
  out.copied = [await paste()]
  await open(ONE)
  out.copied.push(await paste())
}
// ביטול בפסקה ממוספרת שסוגרת מקטע, כשהמספר שלה השתנה
const style = '<w:pStyle w:val="L"/>'
await open(
  p('עץ פרי', style) +
    p('חול אבן', `${style}<w:sectPr>${page}</w:sectPr>`) +
    p('נחל ים') +
    `<w:sectPr>${page}</w:sectPr>`,
  LIST
)
{
  const was = await saved(),
    labels = () => app.view.state.doc.children.map(n => n.attrs.wl)
  at('חול אבן')
  runCommand('section_cont')
  out.numbered = labels()
  undo(app.view.state, app.view.dispatch)
  out.numberedUndone = [await same(was), labels()]
}
// קובץ שלא Word כתב, עם רווחים בין התגים: מאפייני הפסקה שבסוף המקטע לא נכתבים פעמיים
await open(MANY.replaceAll('<w:p><w:pPr>', '<w:p>\n  <w:pPr><w:keepNext/>'))
at('שלג ברד רוח', 4)
runCommand('section_cont')
{
  const { bytes } = await writeWordDocx(app.view.state.doc, app.meta, app.tab.wordPkg),
    xml = new TextDecoder().decode(await zipParts(bytes.slice().buffer)('word/document.xml', true))
  out.spaced = [/<\/w:pPr>\s*<w:pPr/.test(xml), (xml.match(/<w:keepNext\/>/g) || []).length]
}
await open(ONE)
at('ענן גשם', 3)
runCommand('section_odd')
// מעבר שני באותו מסמך, והדף של כולם מתהפך יחד
runCommand('section_next')
runCommand('orient_landscape')
await wait(50)
out.wide = (await saved()).map(x => x.match(/<w:pgSz[^>]*>/)?.[0] || '')

// הקובץ שנשמר נפתח שוב עם אותם מקטעים
{
  const was = [await saved(), shown()],
    { bytes } = await writeWordDocx(app.view.state.doc, app.meta, app.tab.wordPkg)
  await F.openFile(new File([bytes], 'שוב.docx'))
  await wait(400)
  out.reopened = JSON.stringify([await saved(), shown()]) === JSON.stringify(was)
}
return out
