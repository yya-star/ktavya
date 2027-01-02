// המרה של מסמך Word פתוח לחיבור רושם: המקטעים, הטורים, הכיוון, הכותרות ומספרי העמודים עוברים, גם אחרי עריכה שלהם כאן,
// ומה שאין לו מקום בחיבור נאמר לפני ההמרה
const { zipSync, strToU8 } = await import('fflate')
const { TextSelection } = await import('prosemirror-state')
const { runCommand } = await import('ky/src/commands.js')
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')
const wait = ms => new Promise(r => setTimeout(r, ms))

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
  OFFICE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
  PACKAGE = 'http://schemas.openxmlformats.org/package/2006/'
const run = text => `<w:r><w:rPr><w:rtl/></w:rPr><w:t xml:space="preserve">${text}</w:t></w:r>`,
  p = (text, ppr = '') => `<w:p><w:pPr><w:bidi/>${ppr}</w:pPr>${run(text)}</w:p>`,
  field =
    '<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText> PAGE </w:instrText></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>'
const page = (wide = false, side = 1440) =>
  `<w:pgSz w:w="${wide ? 16838 : 11906}" w:h="${wide ? 11906 : 16838}"/><w:pgMar w:top="1440" w:right="${side}" w:bottom="1440" w:left="${side}" w:header="708" w:footer="708" w:gutter="0"/>`
const head = id => `<w:headerReference w:type="default" r:id="rId${id}"/>`,
  foot = '<w:footerReference w:type="default" r:id="rId4"/>',
  sect = inner => `<w:sectPr>${inner}</w:sectPr>`
const PARTS = { 2: 'ענן', 3: 'קשת' }
const docx = body => {
  const files = {
    '[Content_Types].xml': `<Types xmlns="${PACKAGE}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`,
    '_rels/.rels': `<Relationships xmlns="${PACKAGE}relationships"><Relationship Id="rId1" Type="${OFFICE}/officeDocument" Target="word/document.xml"/></Relationships>`,
    'word/_rels/document.xml.rels': `<Relationships xmlns="${PACKAGE}relationships">${Object.keys(PARTS)
      .map(i => `<Relationship Id="rId${i}" Type="${OFFICE}/header" Target="header${i}.xml"/>`)
      .join('')}<Relationship Id="rId4" Type="${OFFICE}/footer" Target="footer4.xml"/></Relationships>`,
    ...Object.fromEntries(
      Object.entries(PARTS).map(([i, text]) => [`word/header${i}.xml`, `<w:hdr xmlns:w="${W}">${p(text)}</w:hdr>`])
    ),
    'word/footer4.xml': `<w:ftr xmlns:w="${W}"><w:p><w:pPr><w:jc w:val="center"/></w:pPr>${field}</w:p></w:ftr>`,
    'word/document.xml': `<w:document xmlns:w="${W}" xmlns:r="${OFFICE}"><w:body>${body}</w:body></w:document>`
  }
  return zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)])))
}
const open = async body => {
  await F.openWord(new File([docx(body)], 'מקטעים.docx'))
  await wait(300)
}
const at = (text, off = 0) => {
  const { view } = app
  let pos = -1
  view.state.doc.forEach((n, q) => pos < 0 && n.textContent === text && (pos = q + 1))
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, pos + off)))
}
const texts = zones => [zones.top.odd, zones.bottom.odd].map(z => (z || []).join('|'))
/** לוחץ "המרה לחיבור רושם". אם נפתח חלון – מה שכתוב בו, ואישור; ואז המבנה של החיבור */
const convert = async () => {
  const done = app.file.convertWord()
  await wait(400)
  const box = document.querySelector('.dlg .pri')?.closest('.dlg'),
    told = box && [...box.querySelectorAll('li')].map(li => li.textContent)
  box?.querySelector('.pri').click()
  await done
  await wait(200)
  document.querySelectorAll('.dlg-back').forEach(d => d.remove())
  const { page: P, body } = app.meta.layout
  return {
    word: !!app.meta.word,
    ...(told && { told }),
    page: [P.w, P.h],
    columns: [body.columns, !!body.colRule],
    numbers: [P.pageNumFmt, P.firstPage ?? null],
    heads: P.hfZones ? texts(P.hfZones) : P.header || P.pageNum,
    blocks: app.view.state.doc.children.map(n => {
      if (n.type.name !== 'section_break') return n.textContent
      const { id, hf, ...own } = n.attrs,
        set = Object.fromEntries(Object.entries(own).filter(([, v]) => v != null))
      return hf ? { ...set, heads: texts(hf.hfZones) } : set
    })
  }
}
const out = {}

// לאורך, לרוחב עם כותרת ומספור משלו, שני טורים באותו עמוד, ומקטע אחרון רגיל
const MANY =
  p('אחת', sect(head(2) + foot + page() + '<w:pgNumType w:start="3"/>')) +
  p('שתיים', sect(head(3) + page(true, 720) + '<w:pgNumType w:fmt="hebrew1" w:start="1"/>')) +
  p('שלוש', sect(page())) +
  p('ארבע', sect(`<w:type w:val="continuous"/>${page()}<w:cols w:num="2" w:sep="1" w:space="400"/>`))
await open(MANY + p('חמש') + sect(`<w:type w:val="oddPage"/>${page()}`))
out.many = await convert()

// המקטע הראשון בטורים, והדף שלו כמו של כולם: הטורים הם של החיבור, בלי מעבר בתחילתו
await open(
  p('אחת', sect(page() + '<w:cols w:num="2" w:sep="1" w:space="400"/>')) +
    p('שתיים', sect(`<w:type w:val="continuous"/>${page()}`)) +
    p('שלוש') +
    sect(`<w:type w:val="continuous"/>${page()}<w:cols w:num="3" w:space="400"/>`)
)
out.firstCols = await convert()

// מקטע שנוסף כאן, עם טורים ומספור, ומסמך בלי מעבר ובלי כותרות
await open(p('אחת שתיים') + p('שלוש') + sect(page()))
at('אחת שתיים', 4)
runCommand('section_next')
runCommand('doc_cols_3')
out.added = await convert()
await open(p('אחת') + p('שתיים') + sect(page()))
out.plain = await convert()

// "רציף" שהדף שלו בכיוון אחר מתחיל ב־Word בעמוד חדש
await open(p('אחת', sect(page())) + p('שתיים') + sect(`<w:type w:val="continuous"/>${page(true)}`))
out.turned = await convert()

// מה שלא עובר
await open(
  p(
    'אחת',
    sect(
      `${page()}<w:pgBorders><w:top w:val="single" w:sz="4" w:space="24"/></w:pgBorders><w:cols w:num="2" w:equalWidth="0"><w:col w:w="2000" w:space="400"/><w:col w:w="6000"/></w:cols>`
    )
  ) +
    p('שתיים', sect(`${head(3)}<w:type w:val="nextColumn"/>${page(false, 900)}`)) +
    p('שלוש') +
    sect(page())
)
out.lost = await convert()
// ביטול בחלון משאיר את מסמך ה־Word
await open(
  p('אחת', sect(`${head(2)}<w:type w:val="nextColumn"/>${page()}`)) +
    p('שתיים') +
    sect(`<w:type w:val="nextColumn"/>${page()}`)
)
{
  const done = app.file.convertWord()
  await wait(400)
  const buttons = [...document.querySelectorAll('.dlg button')]
  buttons.find(b => b.textContent === 'ביטול').click()
  await done
  await wait(100)
  out.cancelled = [!!app.meta.word, app.view.state.doc.childCount]
}
out.errors = app.errors.map(e => String(e.message || e))
return out
