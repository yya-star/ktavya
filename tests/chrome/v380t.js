// סגנונות טקסט בשם חופשי: יצירה מהמסומן, החלה והסרה, עריכה שמשנה את כל המופעים, חיפוש ומחיקה, הדבקה בין חיבורים,
// וסגנון תו אמיתי ב־Word בשני הכיוונים
const { TextSelection } = await import('prosemirror-state')
const { Slice, Fragment } = await import('prosemirror-model')
const { app } = await import('ky/src/ctx.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { makeTab, addTab, metaFromDocx } = await import('ky/src/io/fileops.js')
const { runCommand, toggleTextStyle } = await import('ky/src/commands.js')
const { StylesPane } = await import('ky/src/ui/styles/stylespane.js')
const { editTextStyle } = await import('ky/src/ui/styles/textstyle.js')
const { PasteFilters } = await import('ky/src/editor/paste.js')
const { formatRuns, applyFormat, emptyFormat } = await import('ky/src/ui/shell/findformat.js')
const { exportDOCX } = await import('ky/src/io/export/docx.js')
const { readDocx } = await import('ky/src/io/docx.js')
const strFromU8 = b => new TextDecoder().decode(b)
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
// קובץ zip בלי דחיסה, לקובץ Word שנכתב כאן ביד
function zip(files) {
  const enc = new TextEncoder(),
    parts = [],
    dir = []
  let at = 0
  const head = (sig, more, name, data, tail) => {
    const b = new DataView(new ArrayBuffer(more ? 46 : 30)),
      k = more ? 2 : 0
    b.setUint32(0, sig, true)
    b.setUint32(18 + k, data.length, true)
    b.setUint32(22 + k, data.length, true)
    b.setUint16(26 + k, name.length, true)
    if (more) b.setUint32(42, tail, true)
    return new Uint8Array(b.buffer)
  }
  for (const [n, text] of Object.entries(files)) {
    const name = enc.encode(n),
      data = enc.encode(text)
    dir.push(head(0x02014b50, true, name, data, at), name)
    parts.push(head(0x04034b50, false, name, data), name, data)
    at += 30 + name.length + data.length
  }
  const end = new DataView(new ArrayBuffer(22)),
    n = Object.keys(files).length
  end.setUint32(0, 0x06054b50, true)
  end.setUint16(8, n, true)
  end.setUint16(10, n, true)
  end.setUint32(
    12,
    dir.reduce((a, x) => a + x.length, 0),
    true
  )
  end.setUint32(16, at, true)
  return new Blob([...parts, ...dir, end.buffer]).arrayBuffer()
}
const sleep = ms => new Promise(r => setTimeout(r, ms))
const M = S.marks,
  o = {}
const P = (...kids) => S.nodes.paragraph.create({ id: 'p' + Math.random() }, kids)
const bold = [M.bold.create(), M.font.create({ family: 'David Libre' }), M.size.create({ pt: 15 })]
const D = S.nodes.doc.create(null, [
  P(S.text('ראשון', bold), S.text(' שני שלישי')),
  P(S.text('רביעי חמישי', [M.dibur.create()]), S.text(' שישי'))
])
addTab(makeTab(D, newDocMeta('סגנונות')))
app.ui.setView('write')
await sleep(300)
const v = app.view
const select = word => {
  let at = -1
  v.state.doc.descendants((n, pos) => {
    if (n.isText && at < 0 && n.text.includes(word)) at = pos + n.text.indexOf(word)
  })
  v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, at, at + word.length)))
}
const marksOf = (word, doc = v.state.doc) => {
  let got = null
  doc.descendants(n => {
    if (n.isText && n.text.includes(word)) got ||= n.marks.map(m => m.type.name + (m.attrs.id ? ':' + m.attrs.id : ''))
  })
  return got
}
const press = label => [...document.querySelectorAll('.dlg .btn')].find(b => b.textContent === label).click()
const nameField = () => document.querySelector('.dlg [aria-label="שם הסגנון"]')

// 1. סגנון חדש מהטקסט המסומן: ההגדרות עוברות לסגנון, והעיצוב הישיר יורד
select('ראשון')
runCommand('text_style_new')
await sleep(60)
nameField().value = 'שולחן ערוך'
press('יצירה והחלה על המסומן')
await sleep(60)
o.made = [app.meta.styles.wchars.t1, marksOf('ראשון')]

// 2. שם שכבר קיים נדחה
runCommand('text_style_new')
await sleep(60)
nameField().value = ' שולחן ערוך'
press('יצירה והחלה על המסומן')
await sleep(60)
o.sameName = [Object.keys(app.meta.styles.wchars).length, !!nameField()]
press('ביטול')
await sleep(60)

// 3. החלה מחליפה סגנון תו קבוע; לחיצה שנייה מסירה
select('רביעי')
toggleTextStyle('t1')
o.replaced = marksOf('רביעי')
toggleTextStyle('t1')
o.removed = marksOf('רביעי')
toggleTextStyle('t1')

// 4. עריכה משנה את כל המופעים; עיצוב ישיר על מילה גובר על הסגנון שלה
editTextStyle('t1')
await sleep(60)
const size = document.querySelector('.dlg input[type=number]')
size.value = 20
size.dispatchEvent(new Event('change'))
press('שמירה')
await sleep(200)
const px = word => {
  const span = [...v.dom.querySelectorAll('[data-wc]')].find(e => e.textContent.includes(word))
  const deep = [...span.querySelectorAll('*')].at(-1) || span
  return Math.round((parseFloat(getComputedStyle(deep).fontSize) * 72) / 96)
}
o.edited = [px('ראשון'), px('רביעי')]
select('רביעי')
v.dispatch(v.state.tr.addMark(v.state.selection.from, v.state.selection.to, M.size.create({ pt: 11 })))
o.direct = [px('ראשון'), px('רביעי')]

// 5. בחלונית: בשימוש, עם כפתור עריכה; חיפוש והחלפה לפי הסגנון
const pane = new StylesPane()
pane.usedOnly = true
const tools = document.createElement('div'),
  body = document.createElement('div')
pane.render(tools, body)
const line = [...body.querySelectorAll('.sp-row')].find(r => r.textContent.includes('שולחן ערוך'))
o.pane = [!!line, !!line?.querySelector('.sp-edit')]
const f = { ...emptyFormat().find, char: 't:t1' }
o.found = formatRuns(v.state.doc, f, app.meta, true).map(h => h.match)
const swapped = applyFormat(v.state.tr, 1, 6, { ...emptyFormat().repl, char: 'none' })
o.cleared = marksOf('ראשון', swapped.doc)

// 6. ל־Word ובחזרה: סגנון תו בשם שלו, והריצה מפנה אליו בלי לכתוב מחדש את מה שהוא קובע
app.meta.styles.wchars.t2 = { name: 'heading 1', italic: true, color: '#8a1c1c' }
select('שישי')
toggleTextStyle('t2')
const { blob } = exportDOCX(v.state.doc, app.meta, { mapFonts: true })
const buf = await blob.arrayBuffer()
const files = await unzip(new Uint8Array(buf)),
  part = n => strFromU8(files['word/' + n + '.xml'])
o.xmlStyles = part('styles').match(/<w:style w:type="character"[^>]*KtavyaText_.*?<\/w:style>/g)
o.xmlRun = part('document').match(/<w:r>(?:(?!<\/w:r>).)*ראשון.*?<\/w:r>/)?.[0]
const back = await readDocx(buf)
const meta = metaFromDocx('חזרה', back, false)
o.back = [meta.styles.wchars, marksOf('ראשון', back.doc), marksOf('שישי', back.doc)]

// 7. קובץ Word שלא יצא מרושם: סגנון תו עם ירושה נקרא בשמו, וציון הערה לא נעשה סגנון
const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'
const foreign = await zip({
  'word/document.xml': `<w:document ${W}><w:body><w:p><w:r><w:rPr><w:rStyle w:val="b"/></w:rPr><w:t>מודגש</w:t></w:r><w:r><w:rPr><w:rStyle w:val="fn"/></w:rPr><w:t>ציון</w:t></w:r></w:p></w:body></w:document>`,
  'word/styles.xml':
    `<w:styles ${W}><w:style w:type="character" w:styleId="a"><w:name w:val="בסיס"/><w:rPr><w:rFonts w:cs="David"/><w:bCs/></w:rPr></w:style>` +
    `<w:style w:type="character" w:styleId="b"><w:name w:val="הרמ&quot;א"/><w:basedOn w:val="a"/><w:rPr><w:szCs w:val="26"/></w:rPr></w:style>` +
    `<w:style w:type="character" w:styleId="fn"><w:name w:val="footnote reference"/></w:style></w:styles>`
})
const other = await readDocx(foreign)
o.foreign = [other.textStyles, marksOf('מודגש', other.doc), marksOf('ציון', other.doc)]

// 8. הדבקה לחיבור אחר מביאה איתה את הסגנון; שם שקיים שם – הסגנון שלו נשאר
const slice = new Slice(Fragment.from(v.state.doc.child(0)), 1, 1)
app.transformCopied(slice)
const target = newDocMeta('יעד')
target.styles.wchars = { t1: { name: 'אחר', bold: true } }
const map = PasteFilters.textStyleMap(slice, target)
o.pasted = [[...map], Object.values(target.styles.wchars).map(s => s.name)]
await sleep(30)

// 9. מחיקה: הטקסט נשאר בלי הסגנון
editTextStyle('t1')
await sleep(60)
press('מחיקת הסגנון')
await sleep(60)
press('מחיקה')
await sleep(100)
o.deleted = [Object.keys(app.meta.styles.wchars), marksOf('ראשון'), v.state.doc.textContent]
return o
