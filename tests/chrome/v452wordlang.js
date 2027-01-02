// שפת ההגהה במסמך Word פתוח: הסימון כותב w:lang או w:noProof לריצה, והשפות האחרות שבה, העיצוב ושאר הפסקה נשארים
const { zipSync, strToU8 } = await import('fflate')
const { TextSelection } = await import('prosemirror-state')
const { undo } = await import('prosemirror-history')
const { zipParts } = await import('ky/src/io/docx.js')
const { writeWordDocx } = await import('ky/src/word/wordmode.js')
const { runCommand, commands } = await import('ky/src/commands.js')
const { wordCommandLimit } = await import('ky/src/commands/availability.js')
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')
const wait = ms => new Promise(r => setTimeout(r, ms))

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
  OFFICE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
  PACKAGE = 'http://schemas.openxmlformats.org/package/2006/'
const run = (t, props = '') => `<w:r><w:rPr>${props}</w:rPr><w:t xml:space="preserve">${t}</w:t></w:r>`
const p = (...runs) => `<w:p><w:pPr><w:bidi/></w:pPr>${runs.join('')}</w:p>`
const BODY = [
  p(run('ענן שלג ', '<w:rtl/>'), run('ברד', '<w:b/><w:bCs/><w:rtl/><w:lang w:val="en-GB" w:bidi="ar-SA"/>')),
  p(run('snow rain', '<w:lang w:val="en-GB" w:eastAsia="ja-JP" w:bidi="en-US"/>')),
  p(run('רוח גשם', '<w:noProof/><w:webHidden/><w:rtl/><w:lang w:val="fr-FR" w:bidi="he-IL"/>')),
  p(run('ערפל', '<w:noProof w:val="0"/><w:rtl/><w:lang w:bidi="yi-Hebr"/>')),
  `<w:p><w:pPr><w:bidi/></w:pPr>${run('סוף', '<w:rtl/>')}<w:r><w:footnoteReference w:id="1"/></w:r></w:p>`
].join('')
const part = name =>
  `<Override PartName="/word/${name}.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.${name === 'document' ? 'document.main' : name}+xml"/>`
const file = zipSync({
  '[Content_Types].xml': strToU8(
    `<Types xmlns="${PACKAGE}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${part('document')}${part('footnotes')}</Types>`
  ),
  '_rels/.rels': strToU8(
    `<Relationships xmlns="${PACKAGE}relationships"><Relationship Id="rId1" Type="${OFFICE}/officeDocument" Target="word/document.xml"/></Relationships>`
  ),
  'word/_rels/document.xml.rels': strToU8(
    `<Relationships xmlns="${PACKAGE}relationships"><Relationship Id="rId1" Type="${OFFICE}/footnotes" Target="footnotes.xml"/></Relationships>`
  ),
  'word/footnotes.xml': strToU8(
    `<w:footnotes xmlns:w="${W}"><w:footnote w:id="1"><w:p><w:r><w:footnoteRef/></w:r>${run(' שלג ברד', '<w:rtl/><w:lang w:val="fr-FR"/>')}</w:p></w:footnote></w:footnotes>`
  ),
  'word/document.xml': strToU8(
    `<w:document xmlns:w="${W}" xmlns:r="${OFFICE}"><w:body>${BODY}<w:sectPr/></w:body></w:document>`
  )
})
const open = async () => {
  await F.openFile(new File([file], 'שפה.docx'))
  await wait(300)
}
const saved = async () => {
  const read = zipParts((await writeWordDocx(app.view.state.doc, app.meta, app.tab.wordPkg)).bytes.slice().buffer),
    get = async name => new TextDecoder().decode(await read(name, true)),
    xml = await get('word/document.xml')
  return {
    body: xml.slice(xml.indexOf('<w:body>') + 8, xml.lastIndexOf('<w:sectPr')),
    notes: await get('word/footnotes.xml')
  }
}
const paras = xml => xml.match(/<w:p>.*?<\/w:p>/g).map(x => x.replace('<w:pPr><w:bidi/></w:pPr>', ''))
/** סימון של טקסט בפסקה, ופעולה עליו */
const on = async (index, words, ...ids) => {
  await open()
  let pos = 1
  for (let i = 0; i < index; i++) pos += app.view.state.doc.child(i).nodeSize
  const from = pos + app.view.state.doc.child(index).textContent.indexOf(words)
  app.view.dispatch(app.view.state.tr.setSelection(TextSelection.create(app.view.state.doc, from, from + words.length)))
  for (const id of ids) runCommand(id)
  return paras((await saved()).body)
}
const out = {}

await open()
out.untouched = (await saved()).body === BODY
out.open = ['lang_he', 'lang_yi', 'lang_en', 'lang_none', 'lang_clear'].map(id => wordCommandLimit(id, app))
out.read = app.view.state.doc.children.map(n => n.lastChild.marks.map(m => m.type.name + (m.attrs.code || '')).join())

out.english = (await on(0, 'שלג', 'lang_en'))[0]
out.others = (await saved()).body.endsWith(paras(BODY).slice(1).join('').slice(-60))
out.active = commands.get('lang_en').active(app.view.state)
undo(app.view.state, app.view.dispatch)
out.undo = (await saved()).body === BODY
out.yiddishKeeps = (await on(0, 'ברד', 'lang_yi'))[0]
out.none = (await on(0, 'ברד', 'lang_none'))[0]
out.cleared = (await on(1, 'snow rain', 'lang_clear'))[1]
out.hebrew = (await on(1, 'snow rain', 'lang_he'))[1]
out.proofAgain = (await on(2, 'רוח גשם', 'lang_clear'))[2]
// עיצוב אחר לא נוגע בשפה
out.bold = [
  (await on(0, 'ברד', 'mark_italic'))[0],
  (await on(1, 'snow rain', 'mark_bold'))[1],
  (await on(2, 'רוח גשם', 'mark_bold'))[2],
  (await on(3, 'ערפל', 'mark_bold'))[3]
]
// בהערה
await open()
let at = null
app.view.state.doc.descendants((n, pos) => void (n.type.name === 'note' && (at = pos)))
const note = app.view.state.doc.nodeAt(at)
app.view.dispatch(
  app.view.state.tr.addMark(at + 2, at + note.nodeSize - 1, app.view.state.schema.marks.lang.create({ code: 'yi' }))
)
out.note = (await saved()).notes.match(/<w:lang[^>]*>/g)
return out
