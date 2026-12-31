// עריכת הערה במסמך Word: סגנון הפסקה של ההערה, צבע הציון והעיצוב שבתוכה נשארים בקובץ
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { zipParts } = await import('ky/src/io/docx.js')
const { writeWordDocx } = await import('ky/src/word/wordmode.js')
const { zipSync, strToU8 } = await import('fflate')
const wait = ms => new Promise(r => setTimeout(r, ms))
const o = {}
const text = bytes => new TextDecoder().decode(bytes)
const part = zipParts(Uint8Array.from(atob(window.FIXW['wordstyles.docx']), c => c.charCodeAt(0)).buffer),
  files = {}
for (const name of part.names()) files[name] = await part(name, true)

// סגנונות זרים: פסקת הערה, ציון צבעוני, וסגנון תו בתוך ההערה
files['word/styles.xml'] = strToU8(
  text(files['word/styles.xml']).replace(
    '</w:styles>',
    '<w:style w:type="paragraph" w:customStyle="1" w:styleId="ForeignNote"><w:name w:val="הערה זרה"/><w:rPr><w:sz w:val="18"/></w:rPr></w:style>' +
      '<w:style w:type="paragraph" w:customStyle="1" w:styleId="ForeignMore"><w:name w:val="המשך זר"/></w:style>' +
      '<w:style w:type="character" w:customStyle="1" w:styleId="ForeignMark"><w:name w:val="ציון זר"/><w:rPr><w:color w:val="C00000"/><w:vertAlign w:val="superscript"/></w:rPr></w:style>' +
      '<w:style w:type="character" w:customStyle="1" w:styleId="ForeignIn"><w:name w:val="פנימי זר"/><w:rPr><w:color w:val="0070C0"/></w:rPr></w:style>' +
      '</w:styles>'
  )
)
const r = (t, props = '') => `<w:r><w:rPr>${props}<w:rtl/></w:rPr><w:t xml:space="preserve">${t}</w:t></w:r>`
const MARK = '<w:rPr><w:rStyle w:val="ForeignMark"/><w:rtl/></w:rPr>'
const ref = `<w:r>${MARK}<w:footnoteRef/></w:r>`
const note = (id, body) => `<w:footnote w:id="${id}">${body}</w:footnote>`
const pp = style => `<w:pPr><w:pStyle w:val="${style}"/><w:bidi/></w:pPr>`
files['word/footnotes.xml'] = strToU8(
  text(files['word/footnotes.xml']).replace(
    /(<w:footnotes\b[^>]*>).*(<\/w:footnotes>)/s,
    (_, a, b) =>
      a +
      note(-1, '<w:p><w:r><w:separator/></w:r></w:p>').replace('w:id=', 'w:type="separator" w:id=') +
      note(0, '<w:p><w:r><w:continuationSeparator/></w:r></w:p>').replace(
        'w:id=',
        'w:type="continuationSeparator" w:id='
      ) +
      // רווח בריצה נפרדת אחרי הציון, סגנון תו באמצע, גופן ישיר, ופסקה שנייה בסגנון אחר
      note(
        1,
        `<w:p>${pp('ForeignNote')}${ref}${r(' ')}${r('אלף בית ')}${r('גימל', '<w:rStyle w:val="ForeignIn"/>')}${r(' דלת', '<w:rFonts w:cs="David"/>')}</w:p>` +
          `<w:p>${pp('ForeignMore')}${r('הא ')}<w:r><w:br/></w:r>${r('ואו')}</w:p>`
      ) +
      // הרווח בתוך ריצת הטקסט הראשונה
      note(2, `<w:p>${pp('ForeignNote')}${ref}${r(' זין חית')}</w:p>`) +
      b
  )
)
const cite = id => `<w:r>${MARK}<w:footnoteReference w:id="${id}"/></w:r>`
files['word/document.xml'] = strToU8(
  text(files['word/document.xml']).replace(
    /<w:body>.*?(<w:sectPr\b)/s,
    (_, sect) => `<w:body><w:p>${r('ראשון')}${cite(1)}${r(' שני')}${cite(2)}</w:p>` + sect
  )
)
await F.openFile(new File([zipSync(files)], 'notes.docx'))
await wait(1500)
const v = app.view
o.word = !!app.meta.word
const notes = () => {
  const out = []
  v.state.doc.descendants((n, pos) => {
    if (n.type.name === 'note') out.push({ n, pos })
  })
  return out
}
const save = async () => {
  const got = await writeWordDocx(v.state.doc, app.meta, app.tab.wordPkg)
  const bytes = got.bytes.slice()
  const read = zipParts(bytes.buffer)
  return { foot: text(await read('word/footnotes.xml', true)), doc: text(await read('word/document.xml', true)) }
}
const parses = x => !new DOMParser().parseFromString(x, 'application/xml').querySelector('parsererror')
/** לכל הערה: סגנון כל פסקה, ולכל ריצה – המאפיינים והטקסט */
const shape = xml =>
  [...new DOMParser().parseFromString(xml, 'application/xml').getElementsByTagName('w:footnote')]
    .filter(f => !f.getAttribute('w:type'))
    .map(f =>
      [...f.getElementsByTagName('w:p')].map(p => [
        p.getElementsByTagName('w:pStyle')[0]?.getAttribute('w:val') || '-',
        ...[...p.getElementsByTagName('w:r')].map(run => {
          const props = run.getElementsByTagName('w:rPr')[0]
          const look = props
            ? [...props.children]
                .filter(c => c.localName !== 'rtl')
                .map(c => c.getAttribute('w:val') || c.getAttribute('w:cs') || c.localName)
            : []
          const body = [...run.children]
            .filter(c => c.localName !== 'rPr')
            .map(c => (c.localName === 't' ? c.textContent : '‹' + c.localName + '›'))
          return [...look, body.join('')].join('|')
        })
      ])
    )
const refs = xml => [...xml.matchAll(/<w:r>(?:(?!<\/w:r>).)*<w:footnoteReference\b.*?<\/w:r>/g)].map(m => m[0])
/** הקלדה מיד אחרי המילה */
const type = (i, after, add) => {
  const { n, pos } = notes()[i]
  let at = -1
  n.descendants((c, p) => {
    if (at < 0 && c.isText && c.text.includes(after)) at = pos + 1 + p + c.text.indexOf(after) + after.length
  })
  v.dispatch(v.state.tr.insertText(add, at))
}
const check = async () => {
  const got = await save()
  return {
    valid: parses(got.foot) && parses(got.doc),
    notes: shape(got.foot),
    refs: refs(got.doc).map(x => /w:rStyle w:val="(\w+)"/.exec(x)?.[1] || '-')
  }
}
o.before = await check()
type(0, 'אלף', ' חדש')
type(1, 'חית', ' טית')
o.typed = await check()
// עריכה בתוך סגנון התו ובפסקה השנייה
type(0, 'גימ', 'ם')
type(0, 'ואו', ' יוד')
o.inner = await check()
// שורה חדשה בהערה היא פסקה חדשה, באותו סגנון
{
  const { n, pos } = notes()[1]
  v.dispatch(v.state.tr.insert(pos + n.nodeSize - 1, [S.nodes.hard_break.create(), S.text('כף')]))
}
o.line = await check()
// הדגשה של מילה בסגנון תו משאירה את הסגנון
{
  const { n, pos } = notes()[0]
  let from = -1
  n.descendants((c, p) => {
    if (from < 0 && c.isText && c.text.includes('גימ')) from = pos + 1 + p + c.text.indexOf('גימ')
  })
  v.dispatch(v.state.tr.addMark(from, from + 4, S.marks.bold.create()))
}
o.bold = (await check()).notes[0]
// הקובץ שנשמר נפתח עם אותו טקסט
{
  const { readDocx } = await import('ky/src/io/docx/read.js')
  const got = await writeWordDocx(v.state.doc, app.meta, app.tab.wordPkg)
  const back = await readDocx(got.bytes.slice().buffer, { word: true })
  const textsOf = doc => {
    const out = []
    doc.descendants(n => {
      if (n.type.name === 'note') out.push(n.textBetween(0, n.content.size, '', '↵'))
    })
    return out
  }
  o.reopened = textsOf(back.doc)
  o.same = JSON.stringify(textsOf(back.doc)) === JSON.stringify(textsOf(v.state.doc))
}
// מחיקת הגבול בין שתי פסקאות מצרפת אותן, בסגנון הראשונה
{
  const { n, pos } = notes()[0]
  let at = -1
  n.descendants((c, p) => {
    if (at < 0 && c.type.name === 'hard_break') at = pos + 1 + p
  })
  v.dispatch(v.state.tr.delete(at, at + 1))
}
o.joined = (await check()).notes[0]
// טיוטה מגרסה קודמת, בלי התוכן בפתיחה: ההערה נכתבת מחדש, בסגנון הפסקה ובציון המקוריים
for (const record of Object.values(app.tab.wordPkg.notes)) record.length = 2
o.oldDraft = await check()
return o
