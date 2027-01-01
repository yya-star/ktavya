// קישור שכתוב בקובץ Word כשדה (HYPERLINK) ולא כ־w:hyperlink: עריכת הטקסט שלו משאירה את הקישור, גם כשהוא מילה אחת.
// מחיקה שלו מורידה אותו. שדה שמחשב את מה שהוא מציג (REF) יורד כשהטקסט שלו הוחלף, כמו קודם
const { zipSync, strToU8 } = await import('fflate')
const { zipParts } = await import('ky/src/io/docx.js')
const { writeWordDocx } = await import('ky/src/word/wordmode.js')
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')
const wait = ms => new Promise(r => setTimeout(r, ms))

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
  OFFICE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
  PACKAGE = 'http://schemas.openxmlformats.org/package/2006/'
const t = text => `<w:r><w:t xml:space="preserve">${text}</w:t></w:r>`,
  p = inside => `<w:p>${inside}</w:p>`,
  mark = type => `<w:r><w:fldChar w:fldCharType="${type}"/></w:r>`,
  code = text => `<w:r><w:instrText xml:space="preserve"> ${text} </w:instrText></w:r>`,
  field = (what, inside) => mark('begin') + code(what) + mark('separate') + inside + mark('end')
const LINK = 'HYPERLINK "https://example.com/"'
const body = [
  p(field(LINK, t('ענן'))),
  p(t('לפני ') + field(LINK, t('גשם')) + t(' אחרי')),
  p(t('לפני ') + field(LINK, t('שלג עמוק')) + t(' אחרי')),
  p(t('לפני ') + `<w:fldSimple w:instr=" HYPERLINK &quot;https://example.com/&quot; ">${t('ברד')}</w:fldSimple>`),
  p(t('לפני ') + field('REF x', t('רוח')) + t(' אחרי')),
  // תוכן עניינים: הקישור מקיף שדה של מספר עמוד
  p(field('HYPERLINK \\l "x"', t('נחל ') + field('PAGEREF x', t('7')))),
  // הכתובת הוחלפה במעקב: החדשה נוספה והישנה נמחקה
  p(
    mark('begin') +
      `<w:ins w:id="1" w:author="א">${code('HYPERLINK "https://example.com/new"')}</w:ins>` +
      `<w:del w:id="2" w:author="א">${code(LINK).replaceAll('instrText', 'delInstrText')}</w:del>` +
      mark('separate') +
      t('עץ גבוה') +
      mark('end') +
      t(' עלה')
  )
].join('')
const source = zipSync({
  '[Content_Types].xml': strToU8(
    `<Types xmlns="${PACKAGE}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`
  ),
  '_rels/.rels': strToU8(
    `<Relationships xmlns="${PACKAGE}relationships"><Relationship Id="rId1" Type="${OFFICE}/officeDocument" Target="word/document.xml"/></Relationships>`
  ),
  'word/document.xml': strToU8(
    `<w:document xmlns:w="${W}" xmlns:r="${OFFICE}"><w:body>${body}<w:sectPr/></w:body></w:document>`
  )
})
await F.openFile(new File([source], 'קישורים.docx'))
await wait(700)
const first = app.view.state
/** הפסקאות שהשתנו: {שם השדה: מה שהוא מציג} */
const show = async () => {
  const { bytes } = await writeWordDocx(app.view.state.doc, app.meta, app.tab.wordPkg)
  const root = await zipParts(bytes.slice().buffer)('word/document.xml')
  const line = el => {
    const name = (el.getAttributeNS(W, 'instr') || el.textContent).trim().split(' ')[0]
    if (el.localName === 'instrText') return (el.closest('ins') ? '+' : '') + name + ':'
    if (el.localName === 'delInstrText') return '-' + name + ':'
    if (el.localName === 'fldSimple') return `{${name}:${[...el.children].map(line).join('')}}`
    if (el.localName === 'fldChar') return { begin: '{', end: '}' }[el.getAttributeNS(W, 'fldCharType')] || ''
    return el.localName === 't' ? el.textContent : [...el.children].map(line).join('')
  }
  return [...root.children[0].children].filter(el => el.localName === 'p').map(line)
}
const was = await show()
const out = { was }
/** @param {string} word @param {(tr: any, at: number, to: number) => void} edit */
const after = async (word, edit) => {
  let at = -1
  first.doc.descendants((n, pos) => {
    if (n.isText && n.text.includes(word)) at = pos + n.text.indexOf(word)
  })
  const { tr } = app.view.state
  edit(tr, at, at + word.length)
  app.view.dispatch(tr)
  const now = await show()
  app.view.updateState(first)
  return now.filter((line, i) => line !== was[i])
}
const inside = (tr, at) => tr.insertText('־קר־', at + 1),
  swap = (tr, at, to) => tr.insertText('חול', at, to),
  erase = (tr, at, to) => tr.delete(at, to)
out.alone = await after('ענן', inside)
out.letter = await after('גשם', (tr, at) => tr.insertText('ק', at + 1))
out.inside = await after('גשם', inside)
out.swapped = await after('גשם', swap)
out.erased = await after('גשם', erase)
out.part = await after('עמוק', swap)
out.simple = await after('ברד', inside)
out.simpleErased = await after('ברד', erase)
out.split = (await after('ענן', (tr, at) => tr.split(at + 1))).slice(0, 2)
out.computed = await after('רוח', swap)
out.toc = await after('נחל', swap)
out.tocAll = await after('נחל', (tr, at, to) => tr.insertText('חול', at, to + 2))
// שינוי במעקב
app.meta.settings.track = true
out.tracked = await after('גשם', (tr, at) => tr.insertText('ק', at + 1))
app.meta.settings.track = false
out.readdressed = await after('גבוה', (tr, at) => tr.insertText('ק', at + 1))
out.besideReaddressed = await after('עלה', swap)
for (const tab of app.tabs) tab.dirty = false
return out
