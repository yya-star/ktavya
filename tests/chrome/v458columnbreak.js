// מסמך Word בטורים: "מעבר טור" בתוך פסקה מתחיל טור חדש גם אחרי הקלדה, אחרי שורה חדשה באותה פסקה, בפסקה שיש בה גם מעבר
// עמוד, ובעותק של הפסקה. בקובץ הוא נשאר מעבר טור
const { zipSync, strToU8 } = await import('fflate')
const { undo } = await import('prosemirror-history')
const { schema: S } = await import('ky/src/doc/schema.js')
const { zipParts } = await import('ky/src/io/docx.js')
const { writeWordDocx } = await import('ky/src/word/wordmode.js')
const { convertContent } = await import('ky/src/word/wordlayout/convert.js')
const { services } = await import('ky/src/ctx/services.js')
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
  OFFICE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
  PACKAGE = 'http://schemas.openxmlformats.org/package/2006/',
  TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.'
const wait = ms => new Promise(r => setTimeout(r, ms))
const text = t => `<w:r><w:rPr><w:rtl/></w:rPr><w:t xml:space="preserve">${t}</w:t></w:r>`,
  br = type => `<w:r><w:br${type ? ` w:type="${type}"` : ''}/></w:r>`,
  para = (...inner) => `<w:p><w:pPr><w:bidi/></w:pPr>${inner.join('')}</w:p>`
const BODY =
  para(text('אלף'), br(), text('בית'), br('column'), text('גימל דלת')) +
  para(text('הא'), br('page'), text('וו'), br('column'), text('זין'))
const part = (name, type) => `<Override PartName="/word/${name}.xml" ContentType="${TYPE}${type}+xml"/>`,
  rel = (id, name) => `<Relationship Id="${id}" Type="${OFFICE}/${name}" Target="${name}.xml"/>`
const FILE = zipSync({
  '[Content_Types].xml': strToU8(
    `<Types xmlns="${PACKAGE}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${part('document', 'document.main')}${part('styles', 'styles')}</Types>`
  ),
  '_rels/.rels': strToU8(
    `<Relationships xmlns="${PACKAGE}relationships"><Relationship Id="rId1" Type="${OFFICE}/officeDocument" Target="word/document.xml"/></Relationships>`
  ),
  'word/_rels/document.xml.rels': strToU8(
    `<Relationships xmlns="${PACKAGE}relationships">${rel('rId1', 'styles')}</Relationships>`
  ),
  'word/styles.xml': strToU8(
    `<w:styles xmlns:w="${W}"><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:rPr><w:sz w:val="26"/><w:szCs w:val="26"/></w:rPr></w:style></w:styles>`
  ),
  'word/document.xml': strToU8(
    `<w:document xmlns:w="${W}" xmlns:r="${OFFICE}"><w:body>${BODY}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/><w:cols w:num="2" w:space="454"/><w:bidi/></w:sectPr></w:body></w:document>`
  )
})

await F.openFile(new File([FILE], 'טורים.docx'))
await document.fonts.ready
await wait(600)
const view = app.view,
  first = view.state.doc,
  out = {}
/** העמוד והטור שכל מילה עומדת בהם */
const where = async () => {
  await wait(500)
  const pw = services.pageWrite,
    { left, right } = view.dom.getBoundingClientRect(),
    made = {}
  view.state.doc.descendants((n, pos) => {
    if (!n.isText) return
    for (const m of n.text.matchAll(/[א-ת]{2,}/g)) {
      const at = view.coordsAtPos(pos + m.index + 1),
        page = pw.pages.filter((_, k) => pw.pageTop(k) <= at.top + 1).length
      made[m[0]] = [made[m[0]], page + '.' + (at.left > (left + right) / 2 ? 1 : 2)].filter(Boolean).join(' ')
    }
  })
  return made
}
const saved = async () => {
  const { bytes } = await writeWordDocx(view.state.doc, app.tab.meta, app.tab.wordPkg),
    xml = new TextDecoder().decode(await zipParts(bytes.slice().buffer)('word/document.xml', true))
  return xml.slice(xml.indexOf('<w:body>') + 8, xml.lastIndexOf('<w:sectPr'))
}
const brief = xml =>
  xml
    .replace(/<w:br w:type="(\w+)"\/>/g, '{$1}')
    .replace(/<w:br\/>/g, '{line}')
    .replace(/<\/w:p>/g, '¶')
    .replace(/<[^>]*>/g, '')
const find = word => {
  let from = -1
  view.state.doc.descendants((n, pos) => {
    if (from < 0 && n.isText && n.text.includes(word)) from = pos + n.text.indexOf(word)
  })
  return from
}
const after = async edit => {
  const { tr } = view.state
  edit(tr)
  view.dispatch(tr.setMeta('closeHistory$', true))
  const made = [await where(), brief(await saved())]
  undo(view.state, view.dispatch)
  return [...made, view.state.doc.eq(first) && (await saved()) === BODY]
}
const line = S.nodes.hard_break
out.opened = await where()
out.untouched = (await saved()) === BODY
out.typed = await after(tr => tr.insertText('ממם ', find('בית')))
out.newLine = await after(tr => tr.insert(find('בית'), line.create()))
out.newLineAfterPageBreak = await after(tr => tr.insert(find('וו'), line.create()))
out.removed = await after(tr => tr.delete(find('גימל') - 1, find('גימל')))
out.copied = await after(tr => {
  const p = first.firstChild
  tr.insert(tr.doc.content.size, p.type.create({ ...p.attrs, id: 'copy' }, p.content))
})
const converted = convertContent(first, {})
out.converted = []
converted.descendants(n => void (n.type === line && out.converted.push(n.attrs.col)))
return out
