// המרה בין הערות שוליים להערות סיום במסמך Word פתוח: העיצוב, הקישורים, השינויים במעקב, טבלה שבהערה וסימן משלה עוברים
// לחלק השני של הקובץ. גם כשאין בקובץ חלק כזה וסגנונות כאלה, גם אחרי עריכה, וגם בדרך חזרה.
const { zipSync, strToU8 } = await import('fflate')
const { zipParts } = await import('ky/src/io/docx.js')
const { writeWordDocx, WORD_OFF } = await import('ky/src/word/wordmode.js')
const { runCommand } = await import('ky/src/commands.js')
const { allNotes, findNote } = await import('ky/src/editor/notes.js')
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')
const wait = ms => new Promise(r => setTimeout(r, ms))

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
  OFFICE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
  PACKAGE = 'http://schemas.openxmlformats.org/package/2006/',
  WML = 'application/vnd.openxmlformats-officedocument.wordprocessingml.',
  W14 = 'http://schemas.microsoft.com/office/word/2010/wordml',
  MC = 'http://schemas.openxmlformats.org/markup-compatibility/2006',
  parts = ['footnotes', 'styles']
const t = (text, pr = '') => `<w:r>${pr}<w:t xml:space="preserve">${text}</w:t></w:r>`,
  styled = id => `<w:rPr><w:rStyle w:val="${id}"/></w:rPr>`,
  ref = (id, style = 'FRef', sign = '') =>
    `<w:r>${styled(style)}<w:footnoteReference ${sign && 'w:customMarkFollows="1" '}w:id="${id}"/>${sign}</w:r>`,
  note = (id, inside, { para = 'FText', mark = 'FRef', sign = '<w:footnoteRef/>', after = '' } = {}) =>
    `<w:footnote w:id="${id}"><w:p w14:paraId="0000000${id}"><w:pPr><w:pStyle w:val="${para}"/></w:pPr><w:r>${styled(mark)}${sign}</w:r>${t(' ')}${inside}</w:p>${after}</w:footnote>`,
  star = '<w:t>*</w:t>',
  separator =
    '<w:footnote w:type="separator" w:id="-1"><w:p><w:r><w:separator/></w:r></w:p></w:footnote><w:footnote w:type="continuationSeparator" w:id="0"><w:p><w:r><w:continuationSeparator/></w:r></w:p></w:footnote>'
const notes = [
  note(1, t('ענן ') + t('גשם', '<w:rPr><w:b/><w:emboss/></w:rPr>')),
  note(2, `<w:hyperlink r:id="rId7">${t('קשת')}</w:hyperlink>${t(' ברד')}`),
  note(3, `${t('נחל ')}<w:ins w:id="9" w:author="א" w:date="2026-01-01T00:00:00Z">${t('רוח')}</w:ins>`),
  note(4, t('אבן'), { para: 'Own', mark: 'OwnRef' }),
  note(5, t('גשר'), { sign: star }),
  note(6, t('לוח'), {
    after: `<w:tbl><w:tblPr/><w:tblGrid><w:gridCol/></w:tblGrid><w:tr><w:tc><w:p>${t('תא')}</w:p></w:tc></w:tr></w:tbl><w:p/>`
  })
]
const style = (type, id, name, rest = '') =>
  `<w:style w:type="${type}" w:styleId="${id}"><w:name w:val="${name}"/>${rest}</w:style>`
const source = zipSync({
  '[Content_Types].xml': strToU8(
    `<Types xmlns="${PACKAGE}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="${WML}document.main+xml"/>${parts.map(x => `<Override PartName="/word/${x}.xml" ContentType="${WML}${x}+xml"/>`).join('')}</Types>`
  ),
  '_rels/.rels': strToU8(
    `<Relationships xmlns="${PACKAGE}relationships"><Relationship Id="rId1" Type="${OFFICE}/officeDocument" Target="word/document.xml"/></Relationships>`
  ),
  'word/_rels/document.xml.rels': strToU8(
    `<Relationships xmlns="${PACKAGE}relationships">${parts.map((x, i) => `<Relationship Id="rId${i + 1}" Type="${OFFICE}/${x}" Target="${x}.xml"/>`).join('')}</Relationships>`
  ),
  'word/_rels/footnotes.xml.rels': strToU8(
    `<Relationships xmlns="${PACKAGE}relationships"><Relationship Id="rId7" Type="${OFFICE}/hyperlink" Target="https://example.com/?a=1&amp;b=2" TargetMode="External"/></Relationships>`
  ),
  'word/document.xml': strToU8(
    `<w:document xmlns:w="${W}" xmlns:r="${OFFICE}"><w:body><w:p>${[1, 2, 3].map(i => t('שלג' + i) + ref(i)).join('')}</w:p><w:p>${t('טל')}${ref(4, 'OwnRef')}${t(' ים')}${ref(5, 'FRef', star)}${t(' הר')}<w:ins w:id="8" w:author="א" w:date="2026-01-01T00:00:00Z">${ref(6)}</w:ins></w:p><w:sectPr/></w:body></w:document>`
  ),
  'word/footnotes.xml': strToU8(
    `<w:footnotes xmlns:w="${W}" xmlns:r="${OFFICE}" xmlns:mc="${MC}" xmlns:w14="${W14}" mc:Ignorable="w14">${separator}${notes.join('')}</w:footnotes>`
  ),
  'word/styles.xml': strToU8(
    `<w:styles xmlns:w="${W}">${style('paragraph', 'FText', 'footnote text', '<w:link w:val="FTextChar"/><w:rPr><w:sz w:val="18"/></w:rPr>')}${style('character', 'FRef', 'footnote reference', '<w:rPr><w:vertAlign w:val="superscript"/></w:rPr>')}${style('paragraph', 'Own', 'סגנון אחר')}${style('character', 'OwnRef', 'ציון אחר')}</w:styles>`
  )
})
const save = async () => (await writeWordDocx(app.view.state.doc, app.meta, app.tab.wordPkg)).bytes
const files = async bytes => {
  const read = zipParts(bytes.slice().buffer),
    get = async name =>
      read.names().includes(name) ? new TextDecoder().decode(await read(name, true)).replace(/^<\?xml.*?\?>/, '') : null
  return {
    body: (await get('word/document.xml')).match(/<w:r>(?:(?!<\/w:r>).)*noteReference.*?<\/w:r>/g),
    foot: ((await get('word/footnotes.xml')) || '').match(/<w:footnote [^>]*>.*?<\/w:footnote>/g)?.slice(2) || [],
    end: ((await get('word/endnotes.xml')) || '').match(/<w:endnote [^>]*>.*?<\/w:endnote>/g)?.slice(2) || [],
    root: /<w:endnotes[^>]*>/.exec((await get('word/endnotes.xml')) || '')?.[0],
    rels: await get('word/_rels/endnotes.xml.rels'),
    types: /[^>]*endnotes[^>]*>/.exec(await get('[Content_Types].xml'))?.[0],
    styles: (await get('word/styles.xml')).match(/<w:style .*?<\/w:style>/g).slice(4)
  }
}
const sound = async bytes => {
  const read = zipParts(bytes.slice().buffer)
  for (const name of read.names().filter(n => /\.(xml|rels)$/.test(n)))
    if (
      new DOMParser()
        .parseFromString(new TextDecoder().decode(await read(name, true)), 'application/xml')
        .querySelector('parsererror')
    )
      return name
  return true
}
const list = () =>
  allNotes(app.view.state.doc).map(n => {
    const { node } = findNote(app.view.state.doc, n.id)
    return [n.sys, node.textContent, app.labels.get(n.id).mark]
  })
const out = {}
out.available = ['notes_to_end', 'notes_to_foot'].map(id => !WORD_OFF.has(id))
await F.openFile(new File([source], 'המרה.docx'))
await wait(600)
out.opened = list()
const before = await files(await save())
runCommand('notes_to_end')
out.converted = list()
const bytes = await save()
out.sound = await sound(bytes)
out.saved = await files(bytes)
// ביטול מחזיר את הקובץ למה שהיה
runCommand('undo')
out.undone = JSON.stringify(await files(await save())) === JSON.stringify(before)
runCommand('redo')
// הערה שגם הומרה וגם נערכה
const { pos, node } = findNote(app.view.state.doc, allNotes(app.view.state.doc)[1].id)
app.view.dispatch(app.view.state.tr.insertText(' ועוד', pos + node.nodeSize - 1))
out.edited = (await files(await save())).end[1]
// פתיחה מחדש, והמרה בחזרה: הקובץ חוזר למה שהיה, והסגנון שאינו של Word נשאר בהערה
await F.openFile(new File([bytes], 'חזרה.docx'))
await wait(600)
out.reopened = list()
runCommand('notes_to_foot')
const back = await save()
const again = await files(back)
out.back = {
  sound: await sound(back),
  body: JSON.stringify(again.body) === JSON.stringify(before.body),
  notes: again.foot.map((x, i) => x.replace('rIdKtNote1', 'rId7') === before.foot[i]),
  left: again.end.length
}
for (const tab of app.tabs) tab.dirty = false
return out
