// הפניות בקובץ Word: כיתובים כשדות SEQ, רשימת איורים ותוכן עניינים עם מראה, הפניות לכיתוב ו"לעיל", מפתח, ציטוטים,
// מספור הערות (צורה, התחלה, מקטע) וסימן משלה – נכתבים כשדות אמיתיים וחוזרים כמו שהיו; קריאה של קובץ שנכתב ב־Word;
// והטקסט של כולם ב־HTML, בטקסט וב־Markdown
const { app } = await import('ky/src/ctx.js')
const M = await import('ky/src/doc/model.js')
const { exportDOCX } = await import('ky/src/io/export/docx.js')
const { exportHTML, exportText } = await import('ky/src/io/export/text.js')
const { readDocx } = await import('ky/src/io/docx.js')
const { zipParts } = await import('ky/src/io/docx/parts.js')
const { metaFromDocx } = await import('ky/src/io/fileops/open.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { slimJSON } = await import('ky/src/doc/lateattrs.js')
const { settleFields } = await import('ky/src/doc/autofields.js')
const { EditorState } = await import('prosemirror-state')
const { zipSync, strToU8 } = await import('fflate')
const N = S.nodes,
  o = {}
const T = t => S.text(t)
let n = 0
const id = p => p + ++n
const P = (...c) =>
  N.paragraph.create(
    { id: id('p') },
    c.map(x => (typeof x === 'string' ? T(x) : x))
  )
const H = (t, level = 1, key = id('h')) => N.heading.create({ id: key, level }, T(t))
const cv = document.createElement('canvas')
cv.width = 60
cv.height = 20
const img = (key, a) => N.image.create({ id: key, src: cv.toDataURL(), natW: 60, natH: 20, width: 30, ...a })
const cap = (more = {}) => ({ label: 'איור', fmt: 'num', chap: false, n: '1', above: false, ...more })
const seq = (label, more = {}) => N.seq.create({ label, n: '1', ...more })
const table = () =>
  N.table.create(
    null,
    N.table_row.create(
      null,
      ['א', 'ב'].map(t => N.table_cell.create(null, P(t)))
    )
  )
const X = (term, a = {}) => N.index_entry.create({ term, ...a })
const xr = (to, show, a = {}) => N.xref.create({ to, show, ...a })
const note = (t, mark = null) => N.note.create({ id: id('n'), sys: 's4', mark }, T(t))

const meta = M.newDocMeta('הפניות')
meta.styles.heading[1].num = 'none'
meta.settings.sources = [{ id: 'b', type: 'book', author: 'כהן', title: 'הלכות', year: 'תש״ס' }]
Object.assign(
  meta.systems.find(s => s.id === 's4'),
  { markFmt: 'roman', labelFmt: 'roman', start: 3, reset: 'section' }
)
const outline = P('פסקה בתוכן')
const source = N.doc.create(null, [
  N.toc.create({
    id: 'toc1',
    depth: 3,
    leader: 'dash',
    frame: false,
    levels: [{ bold: true }, { indent: 2, italic: true }]
  }),
  N.toc.create({ id: 'toc2', of: 'איור', title: 'רשימת איורים', inline: true }),
  H('ראשון', 1, 'h-one'),
  P(
    'שדות: ',
    xr('pic1', 'num', { rel: true }),
    ' ',
    xr('pic1', 'body'),
    ' ',
    xr('tab1', 'text', { link: false }),
    ' ',
    xr('h-one', 'dir'),
    ' ',
    xr('h-two', 'num'),
    ' ',
    xr('tab1', 'page', { word: true }),
    X('שבת', { bold: true }),
    X('ברכות', { sub: 'סדר', see: 'שבת' })
  ),
  img('pic1', { caption: 'איור 1: מפה', cap: cap() }),
  img('pic2', { caption: 'איור 2: ציור', cap: cap({ n: '2', above: true }) }),
  img('pic3', { caption: 'כיתוב חופשי' }),
  img('pic4', { caption: 'איור 3: עטופה', wrap: 'around', align: 'right', cap: cap({ n: '3' }) }),
  P('ליד התמונה'),
  N.paragraph.create({ id: 'tab1', align: 'center', keepNext: true }, [
    T('טבלה '),
    seq('טבלה', { fmt: 'heb', chap: true, n: 'א-א' }),
    T(': סדר')
  ]),
  table(),
  N.paragraph.create({ ...outline.attrs, outline: 2 }, outline.content),
  N.section_break.create({ id: 'sec', start: 'page' }),
  H('משנה', 2, 'h-two'),
  P('הערות', note('רגילה'), ' וגם', note('מיוחדת', '✡'), N.cite.create({ src: 'b', page: '5' })),
  N.index_block.create({ id: 'ix', letters: true, runin: true, ranges: true, cols: 1 }),
  N.bib_block.create({ id: 'bib', all: true, title: 'מקורות' })
])
const doc = settleFields(EditorState.create({ doc: source }).tr, meta).doc
const file = new Uint8Array(await exportDOCX(doc, meta).blob.arrayBuffer())
const xmlOf = async (bytes, name) => new TextDecoder().decode(await zipParts(bytes.slice().buffer)(name, true))
const xml = await xmlOf(file, 'word/document.xml')
const decode = s => s.replace(/&quot;/g, '"').replace(/&amp;/g, '&')
const fields = x =>
  [
    ...[...x.matchAll(/w:instr="([^"]*)"/g)].map(m => decode(m[1])),
    ...[...x.matchAll(/<w:instrText[^>]*>([^<]*)</g)].map(m => decode(m[1]))
  ].map(s => s.trim())
o.fields = fields(xml).map(f => f.replace(/_Ref\w+/g, m => (/_Ref[nb]_/.test(m) ? m.slice(0, 6) : '_Ref')))
const styles = await xmlOf(file, 'word/styles.xml'),
  footnotes = await xmlOf(file, 'word/footnotes.xml')
o.valid = [xml, styles, footnotes].map(
  x => !new DOMParser().parseFromString(x, 'text/xml').querySelector('parsererror')
)
// לכל הפניה יש סימנייה בקובץ, ואין שתיים באותו שם או מספר
const marks = [...xml.matchAll(/<w:bookmarkStart w:id="(\d+)" w:name="([^"]*)"/g)]
o.bookmarks = [
  fields(xml)
    .filter(f => /^(REF|PAGEREF)/.test(f))
    .every(f => marks.some(m => m[2] === f.split(' ')[1])),
  new Set(marks.map(m => m[1])).size === marks.length,
  new Set(marks.map(m => m[2])).size === marks.length
]
o.notePr = xml.match(/<w:footnotePr>.*?<\/w:footnotePr>/g)
o.customMark = [/customMarkFollows="1"[^>]*\/><w:t>✡/.test(xml), /<w:t>✡<\/w:t>/.test(footnotes)]
o.tocStyles = (styles.match(/w:styleId="TOC\d".*?<\/w:style>/g) || []).slice(0, 2)

const back = async bytes => {
  const r = await readDocx(bytes.slice().buffer),
    m = metaFromDocx('חזרה', r, false)
  return { doc: settleFields(EditorState.create({ doc: r.doc }).tr, m).doc, meta: m }
}
// מזהים חדשים בכל קריאה, ולכן משווים לפי הסדר
const plain = d => {
  const ids = new Map(),
    name = v => (ids.has(v) || ids.set(v, '#' + ids.size), ids.get(v))
  d.descendants(x => void (x.attrs.id && name(x.attrs.id)))
  return JSON.stringify(slimJSON(d.toJSON()), (k, v) =>
    k === 'id' || k === 'to' ? v && name(v) : k === 'src' && /^data:/.test(v) ? 'img' : v
  )
}
const pickOf = (d, types) => {
  const out = []
  d.descendants(
    x =>
      void (
        types.includes(x.type.name) &&
        out.push(JSON.parse(plain(N.doc.create(null, x.isBlock ? x : N.paragraph.create(null, x)))).content[0])
      )
  )
  return out
}
const r1 = await back(file)
const types = ['toc', 'index_block', 'bib_block', 'seq', 'cite', 'index_entry']
o.same = Object.fromEntries(
  types.map(t => [t, JSON.stringify(pickOf(r1.doc, [t])) === JSON.stringify(pickOf(doc, [t]))])
)
const captions = d => {
  const out = []
  d.descendants(x => void (x.type.name === 'image' && out.push([x.attrs.caption, x.attrs.cap])))
  return out
}
o.captions = captions(r1.doc)
const texts = d => {
  const out = []
  d.descendants(
    x =>
      void (x.type.name === 'xref' && out.push([x.attrs.show, x.attrs.cache, x.attrs.rel, x.attrs.link, x.attrs.word]))
  )
  return out
}
o.xrefs = [texts(doc), texts(r1.doc)]
o.notes = r1.meta.systems.filter(s => s.role === 'foot').map(s => [s.markFmt, s.start, s.reset])
o.noteMarks = pickOf(r1.doc, ['note'])
  .map(x => JSON.stringify(x))
  .map(s => [/"mark":"✡"/.test(s), /"text":"([^"]*)"/.exec(s)[1]])
o.captionPara = r1.doc.children
  .filter(x => x.children.some(c => c.type.name === 'seq'))
  .map(x => [x.children.map(c => c.text || '#' + c.attrs.n).join(''), x.attrs.align, x.attrs.keepNext])
o.again =
  fields(await xmlOf(new Uint8Array(await exportDOCX(r1.doc, r1.meta).blob.arrayBuffer()), 'word/document.xml'))
    .length === fields(xml).length

const { docxRoundTrip } = await import('ky/src/io/export/roundtrip.js')
o.check = await docxRoundTrip(doc, meta, {
  modes: { s1: 'end', s2: 'end', s3: 'end', s4: 'footnote', s5: 'endnote', s6: 'inline' }
})

// ---------- קובץ שנכתב ב־Word: כיתוב, רשימת איורים, הפניה והערות באותיות ----------
const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'
const run = t => `<w:r><w:t xml:space="preserve">${t}</w:t></w:r>`
const fc = (instr, result) =>
  `<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> ${instr} </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r>${result}<w:r><w:fldChar w:fldCharType="end"/></w:r>`
const p = (body, style = '') =>
  `<w:p><w:pPr>${style ? `<w:pStyle w:val="${style}"/>` : ''}<w:bidi/></w:pPr>${body}</w:p>`
const tocRow = t =>
  `<w:p><w:pPr><w:pStyle w:val="TableofFigures"/><w:tabs><w:tab w:val="right" w:leader="underscore" w:pos="8296"/></w:tabs><w:bidi/></w:pPr>`
const foreign = zipSync({
  'word/document.xml': strToU8(
    `<?xml version="1.0"?><w:document ${W}><w:body>` +
      p(
        '<w:bookmarkStart w:id="0" w:name="_Ref1"/>' +
          run('Table ') +
          fc('SEQ Table \\* ARABIC', run('1')) +
          '<w:bookmarkEnd w:id="0"/>' +
          run(' Days'),
        'Caption'
      ) +
      p(
        run('Figure ') +
          `<w:fldSimple w:instr=" STYLEREF 1 \\s ">${run('2')}</w:fldSimple>` +
          run('-') +
          fc('SEQ Figure \\* ARABIC \\s 1', run('3')) +
          run(': Map'),
        'Caption'
      ) +
      p(run('ראו ') + fc('REF _Ref1 \\p \\h', run('לעיל')) + run(' וגם ') + fc('REF _Ref1 \\h', run('Table 1'))) +
      tocRow() +
      `<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> TOC \\h \\z \\c "Table" </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r>${run('Table 1 Days')}<w:r><w:tab/></w:r>${run('1')}<w:r><w:fldChar w:fldCharType="end"/></w:r></w:p>` +
      `<w:sectPr><w:footnotePr><w:numFmt w:val="hebrew1"/><w:numStart w:val="4"/></w:footnotePr><w:pgSz w:w="11906" w:h="16838"/></w:sectPr></w:body></w:document>`
  ),
  'word/styles.xml': strToU8(
    `<?xml version="1.0"?><w:styles ${W}><w:style w:type="paragraph" w:styleId="Caption"><w:name w:val="caption"/></w:style></w:styles>`
  )
})
const f = await back(foreign)
o.foreign = f.doc.children.map(x => [
  x.type.name,
  x.children.map(c => c.text || c.attrs.n || c.attrs.cache).join('|'),
  x.attrs.of,
  x.attrs.leader
])
o.foreignNotes = f.meta.systems.filter(s => s.role === 'foot').map(s => [s.markFmt, s.start])

// ---------- HTML, טקסט ו־Markdown ----------
const html = new DOMParser().parseFromString(exportHTML(doc, meta), 'text/html')
o.html = {
  toc: [...html.querySelectorAll('.toc')].map(t => [...t.querySelectorAll('a')].map(a => a.textContent)),
  links: [...html.querySelectorAll('a[href^="#"]')].every(a =>
    html.getElementById(decodeURIComponent(a.hash.slice(1)))
  ),
  index: [...html.querySelectorAll('.ix-list > *')].map(e => e.textContent),
  xrefs: [...html.querySelectorAll('.xref')].map(e => e.textContent),
  bib: [...html.querySelectorAll('.bib-row')].map(e => e.textContent),
  note: [...html.querySelectorAll('a.nmark')].map(e => e.textContent)
}
o.text = exportText(doc, meta).split('\n').filter(Boolean)
o.md = exportText(doc, meta, true)
  .split('\n')
  .filter(l => /^\s*-|שדות|טבלה/.test(l))
return o
