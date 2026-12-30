// תקלות במקום שבו חלקים שונים נפגשים.
// לחיצה כפולה על רכיב שהתוכנה ממלאת, ועל מעבר מקטע, פותחת את החלון שלו; לחיצה כפולה על מילה לא עושה דבר נוסף
const { app } = await import('ky/src/ctx.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { fieldNode } = await import('ky/src/doc/pagefield.js')
const { newId } = await import('ky/src/util.js')
const { services } = await import('ky/src/ctx/services.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { addTab, makeTab } = await import('ky/src/io/fileops.js')
const { applyNewDocLayout } = await import('ky/src/ui/pages/printlayout.js')
const { printOptions } = await import('ky/src/ui/pages/printoptions.js')
const { livePages } = await import('ky/src/ui/shell/statuslive.js')
const { TextSelection } = await import('prosemirror-state')
const { printedLabel } = await import('ky/src/ui/view/pagenow.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const N = S.nodes,
  o = {},
  errors = []
window.addEventListener('error', e => errors.push(e.message))
await app.file.newDoc('plain')
await w(500)
const v = app.view
const P = (...c) =>
  N.paragraph.create(
    { id: newId() },
    c.map(x => (typeof x === 'string' ? S.text(x) : x))
  )
v.dispatch(
  v.state.tr.replaceWith(0, v.state.doc.content.size, [
    P('פסקה רגילה לבדיקה'),
    P('בעמוד ', fieldNode('page', '1'), ' כאן'),
    N.section_break.create({ id: newId() }),
    P('סוף')
  ])
)
await w(200)
const titles = () => [...document.querySelectorAll('.dlg h2')].map(h => h.textContent)
// שתי לחיצות באותו מקום, כמו של עכבר
const doubleClick = async target => {
  const r = target.getBoundingClientRect(),
    at = { clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, bubbles: true, cancelable: true, button: 0 }
  for (const detail of [1, 2]) {
    target.dispatchEvent(new MouseEvent('mousedown', { ...at, detail, buttons: 1 }))
    target.dispatchEvent(new MouseEvent('mouseup', { ...at, detail }))
    target.dispatchEvent(new MouseEvent('click', { ...at, detail }))
  }
  await w(700)
  const got = titles()
  document
    .querySelectorAll('.dlg')
    .forEach(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })))
  document.querySelector('.dlg .x, .dlg [aria-label="סגירה"]')?.click()
  await w(300)
  return got
}
o.word = await doubleClick(v.dom.querySelector('p'))
o.field = await doubleClick(v.dom.querySelector('.xref'))
let at = 0
v.state.doc.forEach((n, pos) => void (n.type.name === 'section_break' && (at = pos)))
o.section = await doubleClick(v.nodeDOM(at))

// ---------- המספר שמודפס על העמוד, במקטע שהמספור שלו מתחיל מחדש ----------
// שורת המצב, "מעבר אל" והתמונות הממוזערות מראים אותו מספר שכתוב על העמוד עצמו
const long = 'והנה בגמרא מבואר שהדין כך הוא, ואף שיש מקום לומר אחרת. '.repeat(12)
const meta = applyNewDocLayout(newDocMeta('מקטעים'))
Object.assign(meta.layout.page, { pageNum: 'bottom', pageNumFmt: 'num' })
const restarted = N.section_break.create({ id: newId(), start: 'page', pnFmt: 'num', pnStart: 7 })
addTab(makeTab(N.doc.create(null, [...Array.from({ length: 5 }, () => P(long)), restarted, P(long)]), meta))
await w(1200)
const pw = app.pageWrite,
  digits = t => t.match(/\d+/)?.[0]
const compare = shown => shown.map((t, i) => [digits(t || ''), printedLabel(i)].join('=')).join(' ')
o.writing = compare(pw.pages.map(p => pw.pageEls.get(p.uid).num.textContent))
services.ui.setView('pages')
for (let i = 0; i < 60 && !services.pv.state.result; i++) await w(100)
await w(600)
const { result } = services.pv.state
result.els.forEach((_, i) => result.draw?.(i))
o.book = compare(result.els.map(p => p.querySelector('.pnum')?.textContent))

// ---------- "העמוד הנוכחי" בהדפסה הוא העמוד שבשורת המצב: של הסמן, כשהוא על המסך ----------
services.ui.setView('write')
await w(800)
app.view.dispatch(app.view.state.tr.setSelection(TextSelection.atEnd(app.view.state.doc)))
const pane = pw.ws.editorPane
pane.scrollTop += pw.pageTop(2) - pane.getBoundingClientRect().top - pane.clientHeight / 2 // סוף עמוד 2 בראש המסך
await w(500)
o.status = livePages().text
printOptions()
await w(300)
const which = [...document.querySelectorAll('.dlg select')].find(e => e.querySelector('[value=current]'))
which.value = 'current'
which.dispatchEvent(new Event('change', { bubbles: true }))
await w(100)
o.printed = [...document.querySelectorAll('.po-page')].map(e => e.textContent).join()
o.errors = errors
return o
