// שלמות החיבור כשהרבה יכולות נפגשות במסמך אחד: שמירה ופתיחה, ייצוא חוזר זהה, הלוך ושוב ל־Word, גזירה והדבקה עם הפניות,
// מעקב בטבלה עם תאים ממוזגים, ומסמך Word שנשמר בלי שנגעו בו
const { app } = await import('ky/src/ctx.js')
const { docState } = await import('ky/src/ctx/doc.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const M = await import('ky/src/doc/model.js')
const F = await import('ky/src/io/fileops.js')
const ST = await import('ky/src/io/storage.js')
const PL = await import('ky/src/ui/pages/printlayout.js')
const WM = await import('ky/src/word/wordmode.js')
const { setZones } = await import('ky/src/doc/headerzones.js')
const { exportDOCX } = await import('ky/src/io/export.js')
const { readDocx, zipParts } = await import('ky/src/io/docx.js')
const { metaFromDocx } = await import('ky/src/io/fileops/open.js')
const { resolvedDoc } = await import('ky/src/editor/track/resolve.js')
const { applyAll } = await import('ky/src/editor/track/apply.js')
const { wordCommandLimit } = await import('ky/src/commands/availability.js')
const { runCommand } = await import('ky/src/commands.js')
const { undo } = await import('prosemirror-history')
const { selectAll } = await import('prosemirror-commands')
const { TextSelection } = await import('prosemirror-state')
const { Fragment, Slice } = await import('prosemirror-model')
const { zipSync, strToU8 } = await import('fflate')
const w = ms => new Promise(r => setTimeout(r, ms))
const until = async test => {
  for (let i = 0; i < 100 && !test(); i++) await w(100)
}
const o = {}
const N = S.nodes,
  K = S.marks,
  T = JSON.stringify
const A = { author: 'ראובן', date: '2026-03-01T10:20:00Z' }
let count = 0
const id = () => 'bq' + ++count
const t = (s, ...marks) => S.text(s, marks)
const P = (attrs, ...kids) => N.paragraph.create({ id: id(), ...attrs }, kids)
const cell = (attrs, s) => N.table_cell.create(attrs, P({}, t(s)))
const row = (attrs, ...cells) => N.table_row.create(attrs, cells)
const c = document.createElement('canvas')
c.width = 60
c.height = 40
c.getContext('2d').fillRect(0, 0, 60, 40)

const meta = PL.applyNewDocLayout(M.newDocMeta('חיבור עשיר'))
meta.settings.comments = [{ id: 'c1', author: 'משה', date: '2026-03-01T10:00:00Z', text: 'הערה', done: false }]
meta.settings.sources = [{ id: 'src1', type: 'book', author: 'כהן', title: 'ספר', year: 'תש״ף' }]
const page = meta.layout.page
page.hdrDiffOddEven = true
const NUMBER = ['', '{עמוד}', '']
setZones(page, { top: { odd: ['ימין', '', ''], even: ['שמאל', '', ''] }, bottom: { odd: NUMBER, even: NUMBER } })
const NONE = ['', '', '']
// למקטע לרוחב כותרת עליונה משלו, ובלי תחתונה
const hf = {
  hdrDiffOddEven: true,
  hfZones: { top: { odd: ['מקטע', '', ''], even: ['מקטע', '', ''] }, bottom: { odd: NONE, even: NONE } }
}
const doc = N.doc.create(null, [
  N.heading.create({ id: id(), level: 1 }, t('פרק')),
  P({ align: 'left' }, t('לשמאל')),
  P({ align: 'right', lineExact: 16 }, t('לימין')),
  P({ align: 'right', dir: 'ltr', lineHeight: 1.8 }, t('עברית משמאל לימין')),
  N.image.create({
    id: 'img01',
    src: c.toDataURL(),
    width: 40,
    align: 'left',
    caption: 'איור 1: תמונה',
    cap: { label: 'איור', n: '1' }
  }),
  P(
    {},
    t('ראו '),
    N.xref.create({ to: 'img01', show: 'num', cache: 'איור 1' }),
    t(' ו'),
    N.cite.create({ src: 'src1', cache: '(כהן, תש״ף)' }),
    t(' '),
    t('מוער', K.comment.create({ id: 'c1' })),
    t(' '),
    t('נוסף', K.ins.create(A)),
    N.note.create({ id: 'nq1', sys: 's4' }, t('הערה שנוספה'), [K.ins.create(A)]),
    t(' ', K.link.create({ to: 'img01' }))
  ),
  N.table.create({ look: 'band-blue header rows' }, [
    row({}, cell({}, 'כותרת'), cell({}, 'שנייה')),
    row({}, cell({ rowspan: 2 }, 'גבוה'), cell({}, 'א')),
    row({ tc: { del: A } }, cell({}, 'ב')),
    row({}, cell({}, 'ג'), cell({}, 'ד'))
  ]),
  P({}, t('אחרי הטבלה')),
  N.section_break.create({ id: id(), w: 297, h: 210, hf }),
  P({}, t('סוף'))
])
doc.check()
F.addTab(F.makeTab(doc, meta))
await w(1200)
const view = () => docState.view,
  now = () => view().state.doc
const saved = () => {
  const { saved: _, ...file } = ST.serializeTab(docState.tab, view().state)
  return T(file)
}

// ---------- שמירה ופתיחה ----------
{
  const first = ST.parseFile(saved()),
    tab = F.makeTab(first.doc, first.meta, { docId: first.docId, orphans: first.orphans })
  const again = ST.parseFile(T(ST.serializeTab(tab)))
  o.file = [first.copyOnly, T(again.doc) === T(now()), T(again.meta) === T(first.meta)]
}

{
  // צורת עריכה שנבחרה בחיבור שעוד לא נשמר
  const fresh = M.newDocMeta('חדש')
  fresh.systems.find(x => x.role === 'foot').edit = 'popup'
  o.kept = ST.normalizeMeta(JSON.parse(T(fresh))).systems.find(x => x.role === 'foot').edit
}

// ---------- Word: אותו קובץ בכל ייצוא, והלוך ושוב ----------
const partsOf = async bytes => {
  const read = zipParts(new Uint8Array(bytes).slice().buffer),
    out = {}
  for (const name of read.names()) if (!name.endsWith('/')) out[name] = await read(name, true)
  return out
}
const textOf = bytes => new TextDecoder().decode(bytes)
const docx = async (d, m) => new Uint8Array(await exportDOCX(d, m).blob.arrayBuffer())
const bytes = await docx(now(), meta)
{
  const [a, b] = [await partsOf(bytes), await partsOf(await docx(now(), meta))]
  o.twice = Object.keys(a).filter(k => k !== 'docProps/core.xml' && textOf(a[k]) !== textOf(b[k]))
}
const back = async data => {
  const read = await readDocx(data.slice().buffer)
  return { doc: read.doc, meta: metaFromDocx('א', read, false) }
}
const looks = d => {
  const out = []
  d.descendants(n => {
    const { align, dir, lineExact, lineHeight, width } = n.attrs
    if (['לשמאל', 'לימין', 'עברית משמאל לימין'].includes(n.textContent) && n.isTextblock)
      out.push([align, dir, lineExact, lineHeight].map(v => v ?? '-').join(' '))
    if (n.type.name === 'image') out.push(align + ' ' + width)
  })
  return out
}
const one = await back(bytes),
  two = await back(await docx(one.doc, one.meta))
o.look = looks(one.doc)
o.lookAgain = T(looks(two.doc)) === T(o.look)
const sectionHead = d => d.children.find(n => n.type.name === 'section_break').attrs.hf.hfZones
o.head = sectionHead(one.doc)
o.headAgain = T(sectionHead(two.doc)) === T(o.head)

// ---------- מעקב: שורה שיורדת מתוך תא ממוזג ----------
const shape = d => {
  const rows = []
  d.descendants(n => {
    if (n.type.name === 'table_row')
      rows.push(n.children.map(x => x.textContent + (x.attrs.rowspan > 1 ? '×' + x.attrs.rowspan : '')).join('|'))
    return n.type.name !== 'paragraph'
  })
  return rows.join(' / ')
}
const accepted = accept => {
  const { tr } = view().state
  applyAll(tr, accept)
  return shape(tr.doc)
}
o.final = [shape(resolvedDoc(now(), true)), accepted(true)]
o.original = [shape(resolvedDoc(now(), false)), accepted(false)]
{
  const was = T(now().toJSON()),
    { tr } = view().state
  view().dispatch(applyAll(tr, true))
  undo(view().state, view().dispatch)
  o.takenBack = T(now().toJSON()) === was
}
{
  // השורה שיורדת היא זו שהתא מתחיל בה
  const rows = [
    row({ tc: { ins: A } }, cell({ rowspan: 3 }, 'גבוה'), cell({}, 'א')),
    row({}, cell({}, 'ב')),
    row({}, cell({}, 'ג'))
  ]
  o.first = shape(resolvedDoc(N.doc.create(null, [N.table.create(null, rows), P({})]), false))
}

// ---------- גזירה והדבקה ----------
const clip = {}
const fire = (type, data) =>
  view().dom.dispatchEvent(new ClipboardEvent(type, { clipboardData: data, bubbles: true, cancelable: true }))
const paste = async () => {
  const data = new DataTransfer()
  for (const [type, value] of Object.entries(clip)) data.setData(type, value)
  fire('paste', data)
  await w(300)
}
const refs = () => {
  const out = []
  now().descendants(n => {
    if (n.type.name === 'image') out.push('image ' + (n.attrs.id === 'img01'))
    if (n.type.name === 'xref' || n.type.name === 'cite') out.push(n.attrs.cache)
    for (const m of n.marks)
      if (['comment', 'link'].includes(m.type.name)) out.push(m.type.name + ' ' + (m.attrs.id || m.attrs.to))
  })
  return out
}
const before = saved()
selectAll(view().state, tr => view().dispatch(tr))
{
  const data = new DataTransfer()
  fire('cut', data)
  for (const type of ['text/html', 'text/plain']) clip[type] = data.getData(type)
}
await paste()
await w(1200)
o.cut = refs()
while (undo(view().state)) undo(view().state, view().dispatch)
await w(300)
o.undone = saved() === before
await F.newDoc('plain')
await w(500)
await paste()
await w(1200)
o.other = refs()
o.carried = [docState.meta.settings.sources?.map(s => s.id), docState.meta.settings.comments?.map(x => x.text)]

// ---------- הדבקה בתוך תא: הטבלה נשארת שלמה ----------
{
  const inCell = text => {
    let at = 0
    now().descendants((n, pos) => {
      if (n.type.name === 'table_cell' && n.textContent === text) at = pos + 2
    })
    view().dispatch(view().state.tr.setSelection(TextSelection.create(now(), at)))
  }
  const tables = () =>
    now().children.flatMap((n, i) => (n.type.name === 'table' ? [now().child(i + 1).type.name, shape(n)] : []))
  const pasteNodes = async nodes => {
    const { dom, text } = view().serializeForClipboard(new Slice(Fragment.from(nodes), 0, 0))
    Object.assign(clip, { 'text/html': dom.innerHTML, 'text/plain': text })
    await paste()
  }
  const list = N.bullet_list.create({ id: id() }, [
    N.list_item.create(null, P({}, t('פריט'))),
    N.list_item.create(null, P({}, t('עוד')))
  ])
  inCell('ד')
  await pasteNodes([N.heading.create({ id: id(), level: 2 }, t('כותרת בתא')), list, doc.child(4)])
  o.inCell = tables()
  inCell('ג')
  await pasteNodes([N.table.create(null, [row({}, cell({}, 'חדש'), cell({}, 'חדש 2'))])])
  o.cells = tables()
  inCell('חדש')
  await runCommand('divider_caption')
  await until(() => document.querySelector('.dlg.dv-dlg'))
  document.querySelector('.dlg.dv-dlg .pri').click()
  await w(200)
  o.divider = tables()
}

// ---------- מסמך Word ----------
const strange = await partsOf(bytes)
for (const name of Object.keys(strange)) if (name.startsWith('customXml')) delete strange[name]
const drop = (name, pattern) => (strange[name] = strToU8(textOf(strange[name]).replace(pattern, '')))
drop('[Content_Types].xml', /<Override PartName="\/customXml[^>]*>/g)
drop('word/_rels/document.xml.rels', /<Relationship [^>]*customXml[^>]*>/g)
await F.openWord(new File([zipSync(strange)], 'זר.docx'))
await until(() => docState.meta.word)
await w(800)
const wordSave = () => WM.writeWordDocx(now(), docState.meta, docState.tab.wordPkg)
o.untouched = (await wordSave()).report
o.off = ['lead_first', 'letter_big', 'cols_2', 'title_page_frame', 'tpl_mb', 'query', 'dir_auto'].map(
  x => !!wordCommandLimit(x, docState)
)
// פסקה שהופכת משמאל לימין, וכותרת שאין לה סגנון בקובץ
const place = word => {
  let at = 0
  now().descendants((n, pos) => {
    if (n.isTextblock && n.textContent.startsWith(word)) at = pos + 1
  })
  view().dispatch(view().state.tr.setSelection(TextSelection.create(now(), at)))
}
place('לשמאל')
runCommand('dir_ltr')
for (const st of Object.values(docState.meta.styles.para)) if (/^heading 3$/i.test(st.name || '')) st.name = 'אחר'
place('לימין')
runCommand('h3')
await w(200)
const out = (await wordSave()).bytes
o.heading = /<w:style [^>]*><w:name w:val="heading 3"\/>.*?<\/w:style>/
  .exec(textOf((await partsOf(out))['word/styles.xml']))?.[0]
  .includes('<w:outlineLvl w:val="2"/>')
await F.openWord(new File([out], 'שוב.docx'))
await w(1000)
o.word = now()
  .children.filter(n => /^(לשמאל|לימין)$/.test(n.textContent))
  .map(n => [n.type.name, n.attrs.level ?? '-', n.attrs.dir ?? '-'].join(' '))
return o
