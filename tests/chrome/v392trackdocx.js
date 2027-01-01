// מעקב אחר שינויים בקובץ Word: w:ins ו־w:del עם שם ותאריך על טקסט, סוף פסקה, הערות, תמונה, מפריד ושורות טבלה; קריאה חזרה;
// מסמך של Word שנקרא כחיבור; ובמצב תאימות Word – השינויים שבקובץ נשמרים גם כשעורכים לידם, והמעקב אינו זמין.
const { app } = await import('ky/src/ctx.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { exportDOCX } = await import('ky/src/io/export/docx.js')
const { readDocx } = await import('ky/src/io/docx/read.js')
const { metaFromDocx } = await import('ky/src/io/fileops/open.js')
const { zipParts } = await import('ky/src/io/docx/parts.js')
const { resolvedDoc, hasChanges } = await import('ky/src/editor/track/resolve.js')
const { docxRoundTrip } = await import('ky/src/io/export/roundtrip.js')
const { prepareImages } = await import('ky/src/io/export/pictureraster.js')
const { zipSync, strToU8 } = await import('fflate')
const w = ms => new Promise(r => setTimeout(r, ms))
await app.file.newDoc('plain')
await w(400)
const n = S.nodes,
  out = {}
const A = { author: 'ראובן', date: '2026-03-01T10:20:00Z' },
  B = { author: 'Dan <x> & co', date: '2026-03-02T08:00:00Z' }
const ins = (s, by = A, ...more) => S.text(s, [S.marks.ins.create(by), ...more]),
  del = (s, by = A, ...more) => S.text(s, [S.marks.del.create(by), ...more]),
  t = s => S.text(s)
const P = (tc, ...c) => n.paragraph.create({ tc }, c)
const note = (c, marks = []) => n.note.create({ id: 'n' + c.length + marks.length, sys: 's4' }, c, marks)
const cell = s => n.table_cell.create(null, P(null, t(s)))
const row = (tc, ...c) => n.table_row.create({ tc }, c.map(cell))
const c = document.createElement('canvas')
c.width = c.height = 20
c.getContext('2d').fillRect(0, 0, 20, 20)
const doc = n.doc.create(null, [
  n.heading.create({ level: 1, tc: { ins: A } }, [t('כותרת '), ins('חדשה')]),
  P(null, t('רגיל '), ins('נוסף', A, S.marks.bold.create()), t(' ועוד '), del('נמחק', B), t(' וזהו')),
  P({ del: A }, t('סוף הפסקה הזו נמחק')),
  P(null, t('המשך '), S.text('שניהם', [S.marks.ins.create(B), S.marks.del.create(A)])),
  P(
    null,
    t('הערה'),
    note([t('תוכן '), ins('שנוסף'), del('שירד')]),
    t(' ועוד'),
    note([t('הערה שנמחקה')], [S.marks.del.create(A)])
  ),
  P(null, ins('קישור', A, S.marks.link.create({ href: 'https://example.org/' })), t(' סוף')),
  n.divider.create({ kind: 'line', tc: { ins: A } }),
  n.image.create({ src: c.toDataURL(), tc: { del: A } }),
  n.table.create(null, [row(null, 'א', 'ב'), row({ ins: A }, 'ג', 'ד'), row({ del: B }, 'ה', 'ו')]),
  n.table.create({ tc: { ins: A } }, [row(null, 'שלם', 'חדש')]),
  P(null, t('אחרונה'))
])
doc.check()
const sign = tc =>
  tc
    ? '¶' +
      ['ins', 'del']
        .filter(k => tc[k])
        .map(k => (k === 'ins' ? '+' : '-') + tc[k].author)
        .join('')
    : ''
const show = x => {
  if (x.isInline) {
    const text = x.isText ? x.text : x.type.name + '(' + x.children.map(show).join('') + ')'
    const m = x.marks
      .filter(m => /^(ins|del)$/.test(m.type.name))
      .map(m => (m.type.name === 'ins' ? '+' : '-') + m.attrs.author)
    return m.length ? m.join('') + '[' + text + ']' : text
  }
  const inner = x.children.map(show).join('')
  return x.isTextblock
    ? inner + sign(x.attrs.tc) + ' | '
    : '<' + x.type.name + sign(x.attrs.tc) + '>' + (inner ? inner + '</> ' : ' ')
}
const all = d => d.children.map(show)
await prepareImages(doc)
const meta = { ...app.meta, settings: { ...app.meta.settings, track: true } }
const { blob } = exportDOCX(doc, meta, { modes: { s4: 'footnote' } })
const buffer = await blob.arrayBuffer()
const read = zipParts(buffer)
const main = await read('word/document.xml'),
  foot = await read('word/footnotes.xml')
const tags = (xml, name) => [...xml.getElementsByTagName(name)]
out.xml = {
  ins: tags(main, 'w:ins').length,
  del: tags(main, 'w:del').length,
  delText: tags(main, 'w:delText').map(x => x.textContent),
  // w:t בתוך w:del או w:delText מחוצה לו – קובץ ש־Word לא פותח
  wrong:
    tags(main, 'w:t').filter(x => x.closest('del')).length +
    tags(main, 'w:delText').filter(x => !x.closest('del')).length,
  ids: new Set(
    [...tags(main, 'w:ins'), ...tags(main, 'w:del'), ...tags(foot, 'w:ins'), ...tags(foot, 'w:del')].map(x =>
      x.getAttribute('w:id')
    )
  ).size,
  author: tags(main, 'w:del')[0].getAttribute('w:author') + ' ' + tags(main, 'w:del')[0].getAttribute('w:date'),
  mark: tags(main, 'w:pPr')[0].lastElementChild.firstElementChild.nodeName,
  row: tags(main, 'w:trPr').map(x => x.lastElementChild?.nodeName),
  link: tags(main, 'w:hyperlink')[0].firstElementChild.nodeName,
  foot: [tags(foot, 'w:ins').length, tags(foot, 'w:del').length],
  settings: !!tags(await read('word/settings.xml'), 'w:trackRevisions').length
}
const back = await readDocx(buffer)
const before = all(doc),
  after = all(back.doc)
out.back = after.map((x, i) => (x === before[i] ? 'same' : [before[i], x]))
out.dates = [...new Set(JSON.stringify(back.doc.toJSON()).match(/2026-03-0\dT[\d:]+Z/g))]
out.track = [back.track, metaFromDocx('x', back).settings.track]
out.check = (await docxRoundTrip(doc, meta, { modes: { s4: 'footnote' } })).lines

// ----- מסמך של Word (בלי הגדרות רושם) -----
const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'
const by = 'w:id="1" w:author="Ann" w:date="2025-01-02T03:04:05Z"'
const body = `
<w:p><w:r><w:t xml:space="preserve">Before </w:t></w:r><w:ins ${by}><w:r><w:t>added</w:t></w:r></w:ins><w:del ${by}><w:r><w:delText xml:space="preserve"> gone</w:delText></w:r></w:del><w:r><w:t xml:space="preserve"> after</w:t></w:r></w:p>
<w:p><w:pPr><w:rPr><w:del ${by}/></w:rPr></w:pPr><w:del ${by}><w:r><w:delText>whole paragraph</w:delText></w:r></w:del></w:p>
<w:p><w:moveFrom ${by}><w:r><w:t>moved</w:t></w:r></w:moveFrom><w:r><w:t xml:space="preserve"> x </w:t></w:r><w:moveTo ${by}><w:r><w:t>moved</w:t></w:r></w:moveTo></w:p>
<w:tbl><w:tblPr/><w:tblGrid><w:gridCol w:w="2000"/></w:tblGrid><w:tr><w:tc><w:p><w:r><w:t>one</w:t></w:r></w:p></w:tc></w:tr><w:tr><w:trPr><w:del ${by}/></w:trPr><w:tc><w:p><w:del ${by}><w:r><w:delText>two</w:delText></w:r></w:del></w:p></w:tc></w:tr></w:tbl>
<w:p><w:r><w:t>end</w:t></w:r></w:p>`
const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument'
const made = zipSync({
  '[Content_Types].xml': strToU8(
    '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'
  ),
  '_rels/.rels': strToU8(
    `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}" Target="word/document.xml"/></Relationships>`
  ),
  'word/document.xml': strToU8(`<?xml version="1.0"?><w:document ${W}><w:body>${body}<w:sectPr/></w:body></w:document>`)
}).buffer
const foreign = await readDocx(made)
out.foreign = all(foreign.doc)
out.accepted = all(resolvedDoc(foreign.doc))
out.original = all(resolvedDoc(foreign.doc, false))

// ----- מצב תאימות Word -----
const { openWord } = await import('ky/src/io/fileops/open.js')
const { writeWordDocx } = await import('ky/src/word/wordmode.js')
const { runCommand } = await import('ky/src/commands.js')
const { wordCommandLimit } = await import('ky/src/commands/availability.js')
await openWord(new File([made], 'tracked.docx'), null, made)
await w(500)
const v = app.view
out.word = {
  mode: !!app.meta.word,
  text: v.state.doc.children.slice(0, 3).map(x => x.textContent),
  marks: hasChanges(v.state.doc)
}
runCommand('track_changes')
out.word.off = [app.meta.settings.track ?? null, !!wordCommandLimit('track_changes', app)]
let end = 0
v.state.doc.forEach((x, pos) => (end ||= pos + x.nodeSize - 1))
v.dispatch(v.state.tr.insertText('!', end))
const { bytes } = await writeWordDocx(v.state.doc, app.meta, app.tab.wordPkg)
const saved = new XMLSerializer().serializeToString(
  await zipParts(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength))('word/document.xml')
)
out.word.saved = [
  (saved.match(/<w:ins /g) || []).length,
  (saved.match(/<w:del /g) || []).length,
  (saved.match(/<w:delText/g) || []).length,
  (saved.match(/<w:moveFrom /g) || []).length,
  /<w:ins [^>]*><w:r>(?:<w:rPr>(?:(?!<\/w:rPr>).)*<\/w:rPr>)?<w:t[^>]*>!<\/w:t><\/w:r><\/w:ins>/.test(saved)
]
return out
