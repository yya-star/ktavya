// הפניות בדפי הכתיבה: כיתובים ממוספרים לתמונה ולטבלה, רשימת איורים, תוכן עניינים עם מספרי הכותרות ורמת חלוקה,
// הפניה לכיתוב ולפריט ברשימה ("לעיל", "עמוד"), מפתח עם טווחים ואותיות, ציטוטים ורשימת מקורות – עם ביטול, שמירה והעתקה
const { app } = await import('ky/src/ctx.js')
const { services } = await import('ky/src/ctx/services.js')
const { runCommand, commands } = await import('ky/src/commands.js')
const C = await import('ky/src/commands/captions.js')
const TC = await import('ky/src/commands/toc.js')
const { refreshXrefs } = await import('ky/src/editor/xref.js')
const { listTargets } = await import('ky/src/doc/targets.js')
const { slimJSON } = await import('ky/src/doc/lateattrs.js')
const M = await import('ky/src/doc/model.js')
const F = await import('ky/src/io/fileops.js')
const ST = await import('ky/src/io/storage.js')
const PL = await import('ky/src/ui/pages/printlayout.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const { TextSelection, NodeSelection } = await import('prosemirror-state')
const { DOMSerializer, DOMParser: PMParser } = await import('prosemirror-model')
const { undo, redo } = await import('prosemirror-history')
const w = ms => new Promise(r => setTimeout(r, ms))
const N = S.nodes,
  o = {}
const T = 'והנה בגמרא מבואר שהדין כך הוא, ואף שיש מקום לומר אחרת, מכל מקום העיקר כדברי הראשונים. '
const P = (t, a = {}) =>
  N.paragraph.create({ id: newId(), ...a }, typeof t === 'number' ? S.text(T.repeat(t)) : t && S.text(t))
const H = (t, level = 1, a = {}) => N.heading.create({ id: newId(), level, ...a }, S.text(t))
const cv = document.createElement('canvas')
cv.width = 60
cv.height = 20
const img = (a = {}) => N.image.create({ id: newId(), src: cv.toDataURL(), natW: 60, natH: 20, width: 30, ...a })
const table = () =>
  N.table.create(null, [
    N.table_row.create(
      null,
      ['תא', 'שני'].map(t => N.table_cell.create(null, P(t)))
    )
  ])
const open = async kids => {
  const meta = PL.applyNewDocLayout(M.newDocMeta('הפניות'))
  meta.styles.heading[1].num = 'perek'
  meta.styles.heading[2].num = 'none'
  F.addTab(F.makeTab(N.doc.create(null, kids), meta))
  app.ui.writeLayout('pages')
  await settle()
}
const settle = async () => {
  const pw = services.pageWrite
  await w(400) // העימוד מתחיל מעט אחרי השינוי
  for (let i = 0, was = '', same = 0; i < 120 && same < 4; i++) {
    await w(80)
    const now =
      pw.pages.length + '/' + pw.lastMs + '/' + (document.querySelector('.ProseMirror .toc')?.textContent || '')
    same = now === was ? same + 1 : 0
    was = now
  }
}
const V = () => app.view
const find = f => {
  let r = null
  V().state.doc.descendants((n, p) => {
    if (r == null && f(n)) r = p
    return r == null
  })
  return r
}
const caret = text =>
  V().dispatch(
    V().state.tr.setSelection(TextSelection.create(V().state.doc, find(n => n.isText && n.text.includes(text)) + 1))
  )
const pick = f => V().dispatch(V().state.tr.setSelection(NodeSelection.create(V().state.doc, find(f))))
const pics = () => {
  const out = []
  V().state.doc.descendants(n => void (n.type.name === 'image' && out.push(n.attrs.caption)))
  return out
}
const caps = () => {
  const out = []
  V().state.doc.descendants(n => {
    if (n.children.some(c => c.type.name === 'seq')) out.push(n.children.map(c => c.text || '#' + c.attrs.n).join(''))
  })
  return out
}
const toc = i =>
  [...(document.querySelectorAll('.ProseMirror .toc')[i]?.querySelectorAll('.toc-title,.toc-row') || [])].map(
    r => r.textContent
  )
const st = (label, body, more = {}) => ({ label, body, above: false, fmt: 'num', chap: false, ...more })

// ---------- כיתובים ----------
await open([
  H('ראשון'),
  P(3),
  img(),
  P(2),
  table(),
  P(1),
  img({ caption: 'כיתוב חופשי' }),
  H('שני'),
  P(20),
  img(),
  P('סוף החיבור')
])
pick(n => n.type.name === 'image')
C.setCaption(C.captionPlace(), st('איור', 'מפה'))
o.first = pics()
caret('תא')
C.setCaption(C.captionPlace(), st('טבלה', 'סדר הימים', { above: true }))
o.tableCaption = caps()
o.captionBeforeTable = V()
  .state.doc.children.map(n => n.type.name)
  .slice(3, 6)
// תמונה אחרונה, ואז תמונה חדשה לפניה: המספר מתעדכן
const last = V().state.doc.children.findLastIndex(n => n.type.name === 'image')
let at = 0
V().state.doc.forEach((n, off, i) => i === last && (at = off))
V().dispatch(V().state.tr.setSelection(NodeSelection.create(V().state.doc, at)))
C.setCaption(C.captionPlace(), st('איור', 'שלישי'))
o.two = pics()
pick(n => n.type.name === 'image' && n.attrs.caption === 'כיתוב חופשי')
C.setCaption(C.captionPlace(), st('איור', 'כיתוב חופשי'))
o.middle = pics()
undo(V().state, V().dispatch)
o.undo = pics()
redo(V().state, V().dispatch)
// הצורה היא של התווית כולה, עם מספר הפרק
pick(n => n.type.name === 'image' && /שלישי/.test(n.attrs.caption))
C.setCaption(C.captionPlace(), { ...C.currentCaption(C.captionPlace()), fmt: 'heb', chap: true })
o.chapters = pics()
// מחיקת המספר מהכיתוב הופכת אותו לחופשי, והבאים מתקדמים
const { ImageView } = await import('ky/src/editor/imageview.js')
ImageView.setAttrs(
  V(),
  find(n => n.type.name === 'image'),
  { caption: 'בלי מספר' }
)
refreshXrefs()
o.freed = [pics(), V().state.doc.nodeAt(find(n => n.type.name === 'image')).attrs.cap]
undo(V().state, V().dispatch)
refreshXrefs()
o.back = pics()

// ---------- רשימת איורים ותוכן עניינים ----------
V().dispatch(
  V().state.tr.insert(0, [
    N.toc.create({ id: newId() }),
    N.toc.create({ id: newId(), of: 'איור', title: 'רשימת איורים', frame: false }),
    N.toc.create({ id: newId(), of: 'טבלה', title: 'טבלאות', inline: true })
  ])
)
await settle()
o.toc = toc(0)
o.figures = toc(1)
o.tables = toc(2)
o.pages = services.pageWrite.pages.length
caret('סוף החיבור')
runCommand('toc_level_2')
await settle()
o.level = [toc(0), commands.get('toc_level_2').active(), commands.get('toc_level_0').active()]
runCommand('toc_level_0')
// מראה מוכן: לתוכן הקיים, בלי להוסיף שני
TC.applyTocLook('lines')
await settle()
const box = document.querySelector('.ProseMirror .toc'),
  row = box.querySelector('.toc-row')
o.look = {
  count: V().state.doc.children.filter(n => n.type.name === 'toc').length,
  border: getComputedStyle(box).borderTopWidth,
  weight: getComputedStyle(row).fontWeight,
  line: getComputedStyle(row.querySelector('.toc-dots')).borderBottomStyle
}
// Ctrl+לחיצה על שורה
const second = box.querySelectorAll('.toc-row')[1]
second.scrollIntoView({ block: 'center' })
await w(200)
const r = second.getBoundingClientRect()
for (const type of ['mousedown', 'mouseup', 'click'])
  second.dispatchEvent(
    new MouseEvent(type, {
      bubbles: true,
      cancelable: true,
      view: window,
      ctrlKey: true,
      clientX: r.right - 5,
      clientY: r.top + 5,
      button: 0
    })
  )
await w(50)
o.jump = V().state.selection.$from.parent.textContent.slice(0, 20)
runCommand('toc_remove')
o.removed = V()
  .state.doc.children.filter(n => n.type.name === 'toc')
  .map(n => n.attrs.of)

// ---------- הפניות ----------
await open([
  H('פתיחה'),
  P('כאן: '),
  N.ordered_list.create(
    { id: newId(), kind: 'heb' },
    ['ראשון', 'שני'].map(t => N.list_item.create(null, P(t)))
  ),
  P(40),
  img(),
  P('אחרי: ')
])
pick(n => n.type.name === 'image')
C.setCaption(C.captionPlace(), st('איור', 'מפה'))
const targets = listTargets(V().state.doc, app.meta)
o.targets = targets.map(t => [t.kind, t.num, t.text])
const figure = targets.find(t => t.kind === 'caption').id,
  item = targets.filter(t => t.kind === 'list')[1].id
const put = (text, attrs) => {
  const p = find(n => n.isTextblock && n.textContent.startsWith(text)),
    end = p + V().state.doc.nodeAt(p).nodeSize - 1
  V().dispatch(V().state.tr.insert(end, [N.xref.create(attrs), S.text('; ')]))
}
for (const where of ['כאן', 'אחרי']) {
  put(where, { to: figure, show: 'num', rel: true })
  put(where, { to: figure, show: 'text' })
  put(where, { to: figure, show: 'body' })
  put(where, { to: figure, show: 'dir' })
  put(where, { to: figure, show: 'page', word: true, rel: true })
  put(where, { to: item, show: 'num' })
}
refreshXrefs()
await settle()
o.xrefs = [...document.querySelectorAll('.ProseMirror .xref')].map(x => x.textContent)
o.xrefUndo = (undo(V().state, V().dispatch), [...document.querySelectorAll('.ProseMirror .xref')].length)

// ---------- מפתח ----------
const X = (term, a = {}) => N.index_entry.create({ term, ...a })
const long = (...entries) => N.paragraph.create({ id: newId() }, [...entries, S.text(T.repeat(24))])
await open([
  long(X('שבת'), X('ברכות', { sub: 'סדר' })),
  long(X('שבת')),
  long(X('שבת')),
  long(),
  long(X('שבת', { bold: true }), X('תפילה', { see: 'ברכות' })),
  N.index_block.create({ id: newId(), letters: true, ranges: true, runin: true, cols: 1 }),
  P('')
])
o.index = [...document.querySelectorAll('.ProseMirror .ix-list > *')].map(e => [e.className, e.textContent])
o.bold = [...document.querySelectorAll('.ProseMirror .ix-pages span')].map(s => [s.textContent, s.style.fontWeight])
const { markAll } = await import('ky/src/editor/indexmarks.js')
o.marked = markAll('הראשונים', { term: 'ראשונים', sub: null, see: null, bold: false, italic: false })
o.markedAgain = markAll('הראשונים', { term: 'ראשונים', sub: null, see: null, bold: false, italic: false })
o.partWord = markAll('ראשונים', { term: 'חלק ממילה', sub: null, see: null, bold: false, italic: false })

// ---------- ציטוטים ----------
await open([P('דברי המחבר '), P('ועוד '), N.bib_block.create({ id: newId() }), P('')])
app.meta.settings.sources = [
  { id: 'b', type: 'book', author: 'כהן דוד', title: 'הלכות השבת', place: 'ירושלים', publisher: 'המכון', year: 'תש״ס' },
  {
    id: 'a',
    type: 'article',
    author: 'אברהם לוי',
    title: 'על הברכות',
    inside: 'קובץ תורני',
    year: 'תשנ״ח',
    page: '10–20'
  }
]
const cite = (text, attrs) => {
  const p = find(n => n.isTextblock && n.textContent.startsWith(text))
  V().dispatch(V().state.tr.insert(p + V().state.doc.nodeAt(p).nodeSize - 1, N.cite.create(attrs)))
}
cite('דברי', { src: 'b', page: '7' })
refreshXrefs()
const bib = () => [...document.querySelectorAll('.ProseMirror .bib-row')].map(r => r.textContent)
const cites = () => [...document.querySelectorAll('.ProseMirror .cite')].map(r => r.textContent)
o.oneSource = bib()
cite('ועוד', { src: 'a' })
refreshXrefs()
o.cites = [cites(), bib()]
app.meta.settings.citeStyle = 'num'
refreshXrefs()
o.byNumber = [cites(), bib()]
app.meta.settings.sources.pop()
refreshXrefs()
o.missing = [cites(), bib()]

// ---------- שמירה, פתיחה והעתקה ----------
await open([
  N.toc.create({ id: newId(), leader: 'dash', levels: [{ bold: true }, { indent: 2 }] }),
  img({ caption: 'איור 1: מפה', cap: { label: 'איור', fmt: 'num', chap: false, n: '1', above: true } }),
  N.paragraph.create({ id: newId() }, [
    S.text('טבלה '),
    N.seq.create({ label: 'טבלה', n: '1' }),
    N.cite.create({ src: 'b', page: '2', cache: '(ב)' }),
    N.xref.create({ to: 'x', show: 'page', rel: true, word: true, link: false }),
    X('ערך', { italic: true }),
    N.note.create({ id: newId(), sys: 's4', mark: '✡' }, S.text('הערה'))
  ]),
  N.index_block.create({ id: newId(), letters: true }),
  N.bib_block.create({ id: newId(), all: true, cache: ['מקור.'] }),
  P('')
])
const json = JSON.stringify(slimJSON(V().state.doc.toJSON()))
const saved = ST.parseFile(JSON.stringify(ST.serializeTab(app.tab, V().state)))
o.saved = [JSON.stringify(slimJSON(saved.doc.toJSON())) === json, !!saved.copyOnly]
const div = document.createElement('div')
div.append(DOMSerializer.fromSchema(S).serializeFragment(V().state.doc.content))
const noIds = d => JSON.stringify(slimJSON(d.toJSON()), (k, v) => (k === 'id' ? undefined : v))
o.copied = noIds(PMParser.fromSchema(S).parse(div)) === noIds(V().state.doc)
// בלי שימוש בחידושים הקובץ נשאר כמו שהיה
o.slim = [N.toc, N.xref, N.index_entry, N.index_block, N.note, N.image].map(t =>
  Object.keys(slimJSON(t.create().toJSON()).attrs).join()
)
const fig = document.querySelector('.ProseMirror figure')
o.above =
  fig.querySelector('figcaption').getBoundingClientRect().bottom <=
  fig.querySelector('img').getBoundingClientRect().top + 1
return o
