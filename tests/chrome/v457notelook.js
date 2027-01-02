// מסמך Word פתוח: גופן וגודל שנקבעו ישירות בתוך הערה מוצגים בעורך. מסמך שלא נערך נשמר כמו שהיה, שינוי שלהם נכתב, ושינוי
// אחר לא מוריד אותם. בהמרה לחיבור רושם המראה של הביאורים נשאר של הסגנון
const { zipSync, strToU8 } = await import('fflate')
const { undo } = await import('prosemirror-history')
const { schema: S } = await import('ky/src/doc/schema.js')
const { zipParts } = await import('ky/src/io/docx.js')
const { writeWordDocx } = await import('ky/src/word/wordmode.js')
const { convertContent } = await import('ky/src/word/wordlayout/convert.js')
const { notesToBrackets } = await import('ky/src/editor/notes/brackets.js')
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
  OFFICE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
  PACKAGE = 'http://schemas.openxmlformats.org/package/2006/',
  TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.'
const size = n => `<w:sz w:val="${n}"/><w:szCs w:val="${n}"/>`,
  font = name => `<w:rFonts w:ascii="${name}" w:hAnsi="${name}" w:cs="${name}"/>`,
  text = (t, look = '') => `<w:r><w:rPr>${look}<w:rtl/></w:rPr><w:t xml:space="preserve">${t}</w:t></w:r>`,
  para = (inner, props = '') => `<w:p><w:pPr>${props}<w:bidi/></w:pPr>${inner}</w:p>`,
  at = id => `<w:r><w:footnoteReference w:id="${id}"/></w:r>`,
  mark = '<w:r><w:footnoteRef/></w:r>',
  NOTE = '<w:pStyle w:val="FootnoteText"/>'
// סגנון ההערה 10 נקודות, והרגיל 13
const NOTES = [
  para(mark + text(' תפוח ') + text('אגס', font('Arial') + size(28)) + text(' שזיף'), NOTE),
  para(mark + text(' כמו הסגנון', size(20)), NOTE),
  para(mark + text(' סגנון תו', '<w:rStyle w:val="Big"/>' + size(20)), NOTE),
  para(mark + text(' בסגנון הרגיל', size(20))) + para(text('פסקה שנייה', size(20)) + text(' רגילה')),
  para(mark + text(' אחת ') + text('שתיים', size(30)) + text(' שלוש'), NOTE)
]
const BODY = NOTES.map((_, i) => para(text('גוף ' + (i + 1), size(40)) + at(i + 1) + text(' המשך'))).join('')
const note = (id, inner) => `<w:footnote w:id="${id}">${inner}</w:footnote>`
const part = (name, type) => `<Override PartName="/word/${name}.xml" ContentType="${TYPE}${type}+xml"/>`,
  rel = (id, name) => `<Relationship Id="${id}" Type="${OFFICE}/${name}" Target="${name}.xml"/>`
const FILE = zipSync({
  '[Content_Types].xml': strToU8(
    `<Types xmlns="${PACKAGE}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${part('document', 'document.main')}${part('styles', 'styles')}${part('footnotes', 'footnotes')}</Types>`
  ),
  '_rels/.rels': strToU8(
    `<Relationships xmlns="${PACKAGE}relationships"><Relationship Id="rId1" Type="${OFFICE}/officeDocument" Target="word/document.xml"/></Relationships>`
  ),
  'word/_rels/document.xml.rels': strToU8(
    `<Relationships xmlns="${PACKAGE}relationships">${rel('rId1', 'styles')}${rel('rId3', 'footnotes')}</Relationships>`
  ),
  'word/styles.xml': strToU8(
    `<w:styles xmlns:w="${W}"><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:rPr>${size(26)}</w:rPr></w:style><w:style w:type="paragraph" w:styleId="FootnoteText"><w:name w:val="footnote text"/><w:basedOn w:val="Normal"/><w:rPr>${size(20)}</w:rPr></w:style><w:style w:type="character" w:styleId="Big"><w:name w:val="Big"/><w:rPr>${size(36)}</w:rPr></w:style></w:styles>`
  ),
  'word/footnotes.xml': strToU8(
    `<w:footnotes xmlns:w="${W}">${NOTES.map((n, i) => note(i + 1, n)).join('')}</w:footnotes>`
  ),
  'word/document.xml': strToU8(
    `<w:document xmlns:w="${W}" xmlns:r="${OFFICE}"><w:body>${BODY}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr></w:body></w:document>`
  )
})

await F.openFile(new File([FILE], 'הערות.docx'))
await new Promise(r => setTimeout(r, 400))
const view = app.view,
  first = view.state.doc,
  out = {}
const show = doc => {
  const found = []
  doc.descendants(n => {
    if (n.type.name !== 'note') return
    const look = c => c.marks.map(m => m.attrs.pt || m.attrs.family || m.type.name).join(' ')
    found.push(n.children.map(c => (c.isText ? c.text : '⏎') + (look(c) && `<${look(c)}>`)).join('|'))
  })
  return found
}
/** ההערות בקובץ, או הגוף: כל ריצה עם המאפיינים שלה */
const saved = async (name = 'footnotes') => {
  const { bytes } = await writeWordDocx(view.state.doc, app.tab.meta, app.tab.wordPkg)
  return new TextDecoder().decode(await zipParts(bytes.slice().buffer)(`word/${name}.xml`, true))
}
const original = NOTES.map((n, i) => note(i + 1, n))
const runs = xml =>
  [...xml.matchAll(/<w:r>(.*?)<\/w:r>/g)].map(m =>
    m[1]
      .replace(/<\/?w:(rPr|t)\b[^>]*>|<w:rtl\/>|<w:szCs[^>]*>| w:(hAnsi|cs)="[^"]*"/g, '')
      .replace(/<w:(\w+)( w:\w+="([^"]*)")?\/>/g, '<$1 $3>')
  )
const inFile = xml => [...xml.matchAll(/<w:footnote .*?<\/w:footnote>/g)].map(m => m[0])
const changed = async () => {
  const now = inFile(await saved()),
    made = now.filter(n => !original.some(o => o.replace(/w:id="\d+"/, '') === n.replace(/w:id="\d+"/, '')))
  return made.map(runs)
}
/** המקום של מילה בתוך הערה */
const find = word => {
  let from = -1
  view.state.doc.descendants((n, pos) => {
    if (from < 0 && n.isText && n.text.includes(word)) from = pos + n.text.indexOf(word)
  })
  return [from, from + word.length]
}
const after = async edit => {
  const { tr } = view.state
  edit(tr)
  view.dispatch(tr.setMeta('closeHistory$', true))
  const made = await changed()
  undo(view.state, view.dispatch)
  return [...made, view.state.doc.eq(first) && !(await changed()).length]
}
const { bold, size: pt, font: family } = S.marks
out.shown = show(first)
out.untouched = !(await changed()).length
out.bold = await after(tr => tr.addMark(...find('אגס'), bold.create()))
out.boldOverStyle = await after(tr => tr.addMark(...find('סגנון תו'), bold.create()))
out.smaller = await after(tr => tr.addMark(...find('אגס'), pt.create({ pt: 8 })))
out.plain = await after(tr => tr.removeMark(...find('אגס'), pt).removeMark(...find('אגס'), family))
out.typed = await after(tr => tr.insertText('ים', find('אגס')[1]))
out.newLook = await after(tr => tr.addMark(...find('שזיף'), pt.create({ pt: 16 })))
// הטקסט של ההערה עובר לגוף בסוגריים, עם הגודל שהיה לו
notesToBrackets('round', app.tab.meta.systems.find(x => x.word)?.id || 's4')
out.brackets = [...(await saved('document')).matchAll(/<w:p>.*?<\/w:p>/g)].map(m => runs(m[0]))
undo(view.state, view.dispatch)
// המרה לחיבור: רק מה שנקבע כאן
view.dispatch(view.state.tr.addMark(...find('שזיף'), pt.create({ pt: 16 })))
const { wordPkg } = app.tab
out.converted = show(convertContent(view.state.doc, wordPkg.objects, undefined, false, wordPkg.notes))
return out
