// הפניות בקובץ Word פתוח: כיתוב לטבלה והפניה נשמרים כשדות עם סימנייה בפסקת היעד, שאר הפסקאות נשארות כמו במקור;
// מה שאי אפשר לשמור חסום, ותוכן עניינים, מפתח ורשימת מקורות שהודבקו מחיבור רושם נכתבים ולא נעלמים
const { app } = await import('ky/src/ctx.js')
const { runCommand } = await import('ky/src/commands.js')
const C = await import('ky/src/commands/captions.js')
const F = await import('ky/src/io/fileops.js')
const { readDocx, zipParts } = await import('ky/src/io/docx.js')
const { writeWordDocx, WORD_OFF } = await import('ky/src/word/wordmode.js')
const { refreshXrefs } = await import('ky/src/editor/xref.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const { TextSelection } = await import('prosemirror-state')
const wait = ms => new Promise(r => setTimeout(r, ms))
const o = {}
const src = Uint8Array.from(atob(window.FIXW['wordstyles.docx']), c => c.charCodeAt(0))
await F.openFile(new File([src], 'wordstyles.docx'))
await wait(1200)
const v = app.view,
  N = S.nodes
const save = async () => {
  const { bytes, report } = await writeWordDocx(v.state.doc, app.meta, app.tab.wordPkg)
  const xml = new TextDecoder().decode(await zipParts(bytes.slice().buffer)('word/document.xml', true))
  return { bytes, report, xml }
}
app.meta.settings.sources = [{ id: 'x', author: 'כהן', year: 'תש״ס' }]
const before = await save()
o.untouched = [before.report.rewritten, before.xml.includes('_Ref')]
const heads = []
v.state.doc.descendants((n, pos) => void (n.type.name === 'heading' && n.content.size && heads.push({ n, pos })))
const target = heads[0].n.attrs.id
let tableAt = null
v.state.doc.descendants((n, pos) => void (tableAt ??= n.type.name === 'table' ? pos : null))
v.dispatch(v.state.tr.setSelection(TextSelection.near(v.state.doc.resolve(tableAt + 3))))
C.setCaption(C.captionPlace(), { label: 'טבלה', body: 'מידות', above: true, fmt: 'num', chap: false })
// הפניות בפסקה חדשה בסוף
v.dispatch(
  v.state.tr.insert(v.state.doc.content.size, [
    N.paragraph.create({ id: newId() }, [
      S.text('ראו '),
      N.xref.create({ to: target, show: 'text' }),
      S.text(' ב'),
      N.xref.create({ to: target, show: 'page', word: true }),
      N.index_entry.create({ term: 'ערך', see: 'אחר', bold: true }),
      N.cite.create({ src: 'x', cache: '(כהן, תש״ס)' })
    ]),
    N.toc.create({ id: newId(), depth: 1 }),
    N.index_block.create({ id: newId() }),
    N.bib_block.create({ id: newId(), title: 'מקורות', cache: ['כהן, הלכות.'] })
  ])
)
refreshXrefs()
const saved = await save()
const decode = s => s.replace(/&quot;/g, '"').replace(/&amp;/g, '&')
const at = saved.xml.indexOf('SEQ טבלה')
o.caption = /<w:p>(?:(?!<w:p>).)*SEQ טבלה.*?<\/w:p>/.exec(saved.xml)?.[0].replace(/_Ref\w+/g, '_Ref')
o.captionBeforeTable = at > 0 && at < saved.xml.indexOf('<w:tbl')
o.fields = [
  ...[...saved.xml.matchAll(/w:instr="([^"]*)"/g)].map(m => decode(m[1]).trim()),
  ...[...saved.xml.matchAll(/<w:instrText[^>]*>([^<]*)</g)].map(m => decode(m[1]).trim())
]
  .filter(f => /SEQ|_Ref|XE|KTAVYA|TOC|INDEX/.test(f))
  .map(f => f.replace(/_Ref\w+/g, '_Ref'))
const mark = /w:instr=" REF (\S+)/.exec(saved.xml)[1]
o.bookmark = saved.xml.split(`w:name="${mark}"`).length - 1
o.dirtyPage = /PAGEREF[^>]*w:dirty="true"/.test(saved.xml)
o.valid = !new DOMParser().parseFromString(saved.xml, 'text/xml').querySelector('parsererror')
// רק הפסקאות החדשות נכתבו מחדש
o.rewritten = [before.report.kept, saved.report.kept, saved.report.rewritten]
const again = await readDocx(saved.bytes.slice().buffer, { word: true })
o.reopened = again.doc.textContent.includes('טבלה 1: מידות') && again.doc.textContent.includes('(כהן, תש״ס)')
// עותק שהומר: הכיתוב, ההפניה והציטוט חוזרים להיות פעילים
const converted = await readDocx(saved.bytes.slice().buffer),
  kinds = {}
converted.doc.descendants(
  n =>
    void (
      ['seq', 'xref', 'cite', 'toc', 'index_block', 'bib_block', 'index_entry'].includes(n.type.name) &&
      (kinds[n.type.name] = (kinds[n.type.name] || 0) + 1)
    )
)
o.converted = kinds
o.off = ['toc', 'toc_options', 'index_insert', 'figures_toc', 'bib_insert', 'footnote_dialog', 'note_mark'].filter(
  id => !WORD_OFF.has(id)
)
o.on = ['caption_add', 'xref', 'index_mark', 'cite_insert'].filter(id => WORD_OFF.has(id))
return o
