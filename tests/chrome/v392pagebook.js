// מקטעים בעמודים עצמם, בדפי הכתיבה ובשני מנועי הספר: מספור עמודים אחר, כותרות אחרות, התחלה בעמוד אי־זוגי, דף לרוחב,
// שדות "מספר העמוד" בתוך הטקסט, מספר הפרק, והדפסה של דפים במידות שונות
const { app } = await import('ky/src/ctx.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const M = await import('ky/src/doc/model.js')
const F = await import('ky/src/io/fileops.js')
const PL = await import('ky/src/ui/pages/printlayout.js')
const C = await import('ky/src/layout/choose.js')
const { fieldNode } = await import('ky/src/doc/pagefield.js')
const { setZones } = await import('ky/src/doc/headers.js')
const { runCommand } = await import('ky/src/commands.js')
const { userPrefs } = await import('ky/src/ctx/prefs.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const o = {}
const N = S.nodes
const T = 'והנה בגמרא מבואר שהדין כך הוא, ואף שיש מקום לומר אחרת, מכל מקום העיקר כדברי הראשונים. '
const P = n => N.paragraph.create({ id: newId() }, S.text(T.repeat(n)))
const H = (t, id = newId()) => N.heading.create({ id, level: 1 }, S.text(t))
const section = a => N.section_break.create({ id: newId(), ...a })
const here = () =>
  N.paragraph.create({ id: newId() }, [S.text('עמוד '), fieldNode('page'), S.text(' מתוך '), fieldNode('pages')])
const host = css => {
  const e = document.createElement('div')
  e.style.cssText = css
  document.body.append(e)
  return e
}
const measure = host('position:absolute;left:-30000px;top:0'),
  shown = host('position:absolute;left:0;top:0;z-index:99999;background:#888')
const run = async (engine, doc, meta) => {
  userPrefs.prefs.layoutEngine = engine
  const r = await C.layoutDocument(doc, meta, measure, shown, {})
  r.els.forEach((_, i) => r.draw?.(i))
  if (r.engine) shown.replaceChildren(r.style.cloneNode(true), ...r.els)
  return r
}
const text = e =>
  e && e.style.visibility !== 'hidden'
    ? [...(e.querySelectorAll('.hfz').length ? e.querySelectorAll('.hfz') : [e])].map(x => x.textContent).join('/')
    : ''
const facts = r =>
  r.els.map(p =>
    [
      p.classList.contains('blank-page') ? 'ריק' : text(p.querySelector('.phead')),
      p.classList.contains('blank-page') ? '' : text(p.querySelector('.pnum')),
      parseFloat(p.style.width) > parseFloat(p.style.height) ? 'לרוחב' : 'לאורך'
    ].join(' | ')
  )
const inText = r => r.els.flatMap(p => [...p.querySelectorAll('.xref,.tocp')].map(x => x.textContent)).join(' ')

const own = {
  hfZones: { top: { odd: ['', 'נספח', ''] }, bottom: { odd: ['{עמוד}', '', ''] } },
  hdrDiffOddEven: false,
  hdrFirst: false,
  headerRule: false
}
const doc = N.doc.create(null, [
  N.toc.create({ id: newId() }),
  H('הקדמה'),
  here(),
  P(3),
  section({ start: 'odd', pnFmt: 'num', pnStart: 1 }),
  H('פרק ראשון'),
  here(),
  ...Array.from({ length: 12 }, () => P(4)),
  section({ start: 'page', pnFmt: 'num', w: 297, h: 210, hf: own }),
  H('טבלאות'),
  here(),
  P(3),
  section({ start: 'page', pnFmt: 'num', pnHide: true }),
  H('סוף דבר'),
  here()
])
const meta = PL.applyNewDocLayout(M.newDocMeta('ספר'))
meta.layout.page.pageNumFmt = 'roman'
setZones(meta.layout.page, { top: { odd: ['{שם}', '', '{פרק}'] }, bottom: { odd: ['', '{עמוד}', ''] } }, [own])

// ---------- דפי הכתיבה ----------
F.addTab(F.makeTab(doc, meta))
await w(1500)
const pw = app.pageWrite,
  boxOf = k => (k ? pw.pageEls.get(pw.pages[k - 1].uid).top : pw.firstHeader),
  numOf = k => pw.pageEls.get(pw.pages[k].uid).num
o.writing = pw.pages.map((p, k) =>
  [p.brk?.blank ? 'ריק' : text(boxOf(k).querySelector('.pw-head')), text(numOf(k))].join(' | ')
)
o.writingText = [...app.view.dom.querySelectorAll('.xref[data-show=page],.tocp')].map(x => x.textContent).join(' ')

// ---------- שני המנועים ----------
const lines = await run('lines', doc, meta)
o.lines = { engine: lines.engine, pages: facts(lines), text: inText(lines) }
const book = await run('book', doc, meta)
o.book = {
  engine: book.engine || 'book',
  same: JSON.stringify(facts(book)) === JSON.stringify(o.lines.pages),
  text: inText(book)
}
o.why = C.engineLog.why
// הטקסט בדף הרחב ברוחב שלו, ולא יוצא מהמסגרת
const wide = lines.els.findIndex(p => parseFloat(p.style.width) > 1000)
shown.replaceChildren(lines.style.cloneNode(true), ...lines.els)
const lineW = Math.max(...[...lines.els[wide].querySelectorAll('.ln')].map(l => l.getBoundingClientRect().width))
o.wideText = Math.round(lineW / (96 / 25.4)) + ' מ״מ'
o.pageOf = [lines.pageOf(doc.child(5).attrs.id), lines.pageOf(doc.lastChild.attrs.id)]
// מקטע עם שוליים משלו, גם הוא במנוע השורות
const narrow = await run('lines', N.doc.create(null, [P(2), section({ start: 'page', inner: 60 }), P(2)]), meta)
o.margins = [
  narrow.engine,
  ...narrow.els.map(p => Math.round(parseFloat(p.querySelector('.flow-frame').style.right) / (96 / 25.4)))
]

// ---------- מספר הפרק, וצורות המספר ----------
const chapters = N.doc.create(null, [
  H('אחד', 'h1'),
  P(1),
  section({ start: 'page', pnStart: 5 }),
  H('שניים', 'h2'),
  P(1)
])
const numbered = structuredClone(meta)
numbered.styles.heading[1].num = 'heb'
Object.assign(numbered.layout.page, { pageNumFmt: 'num', pageNumChap: 1, pageNumSep: '.' })
const footers = r => r.els.map(p => text(p.querySelector('.pnum')).replace(/\//g, ''))
o.chapter = footers(await run('lines', chapters, numbered))
const { pageLabel } = await import('ky/src/doc/pagenumbers.js')
o.formats = Object.fromEntries(
  ['heb', 'num', 'dash', 'roman', 'ROMAN', 'abc', 'ABC', 'daf', 'חדש'].map(fmt => [
    fmt,
    [0, 3, 27].map(i => pageLabel({ layout: { page: { pageNumFmt: fmt } } }, i)).join(' ')
  ])
)
// בלי מקטעים שמספורם שונה – בדיוק כמו קודם
const plain = await run('lines', N.doc.create(null, [P(1), section({ start: 'page' }), P(1)]), meta)
o.plain = footers(plain)
userPrefs.prefs.layoutEngine = 'lines'
shown.remove()
measure.remove()

// ---------- שינוי בעורך: המספרים מתעדכנים, וביטול מחזיר ----------
const at = app.view.state.doc.children.findIndex(n => n.type.name === 'section_break')
const posOf = i => app.view.state.doc.children.slice(0, i).reduce((n, c) => n + c.nodeSize, 0)
app.view.dispatch(
  app.view.state.tr.setNodeMarkup(posOf(at), null, { ...app.view.state.doc.child(at).attrs, pnStart: 11 })
)
await w(900)
o.edited = text(numOf(2))
runCommand('undo')
await w(900)
o.undone = text(numOf(2))

// ---------- שדה בתוך ביאור: העמוד שהביאור עומד בו ----------
const noted = N.doc.create(null, [
  P(2),
  N.page_break.create({ id: newId() }),
  N.paragraph.create({ id: newId() }, [
    S.text('פסקה'),
    N.note.create({ id: newId('n'), sys: meta.systems[0].id }, [S.text('בעמוד '), fieldNode('page')])
  ]),
  N.page_break.create({ id: newId() }),
  P(1)
])
const single = PL.applyNewDocLayout(M.newDocMeta('ביאור'))
single.layout.page.pageNumFmt = 'num'
F.addTab(F.makeTab(noted, single))
await w(1200)
o.inNote = [...document.querySelectorAll('.pw-notes .xref')].map(x => x.textContent).join()

// ---------- יישור לגובה העמוד, גם בזמן הכתיבה (הסימון של מעבר המקטע תופס כמה מ״מ) ----------
const middle = async (vAlign, doc) => {
  const m = PL.applyNewDocLayout(M.newDocMeta('גובה'))
  m.layout.body.vAlign = vAlign
  F.addTab(F.makeTab(doc, m))
  await w(900)
  const g = pw.geom(),
    ratio = pw.ratio()
  // המרחק של הטקסט מהשוליים העליונים ומהתחתונים, במ״מ
  return pw.pages.map((_, k) => {
    const from = pw.pageTop(k),
      own = [...app.view.dom.children].filter(e => {
        const y = e.getBoundingClientRect().top
        return !e.matches('.pw-w,.sectbreak') && y >= from && y < from + g.H * ratio
      }),
      top = own[0].getBoundingClientRect().top - from,
      bottom = from + g.H * ratio - own.at(-1).getBoundingClientRect().bottom
    return [top / ratio - g.top, bottom / ratio - g.bottom].map(v => Math.round(v / (96 / 25.4) / 5) * 5).join('/')
  })
}
const two = () => N.doc.create(null, [P(3), section({ start: 'page' }), P(6)])
o.center = (await middle('center', two())).map(x => x.split('/')).map(([a, b]) => Math.abs(a - b) <= 10 && +a > 50)
o.bottom = (await middle('bottom', two())).map(x => +x.split('/')[0] > 100 && +x.split('/')[1] <= 10)
o.topAgain = (await middle(undefined, two())).map(x => +x.split('/')[0])
F.switchTab(app.tabs.find(t => t.meta.title === 'ספר'))
await w(700)

// ---------- הדפסה ----------
app.ui.setView('pages')
await w(2500)
window.print = () => {}
await app.pv.print({})
await w(400)
const root = document.getElementById('print-root')
o.printed = {
  rules: root.querySelector('style').textContent.split('\n'),
  pages: [...root.querySelectorAll(':scope > .page')].map(p => p.style.getPropertyValue('page') || 'רגיל')
}
root.replaceChildren()
o.errors = app.errors.length
return o
