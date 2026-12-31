// דף שער מעוטר: מאפיין שנשמר רק כשהוא בשימוש, ציור מאחורי הטקסט בעורך, בדפי הכתיבה, בשני מנועי העימוד ובהדפסה,
// בלי כותרת ומספר עמוד, וכל פעולה היא צעד ביטול אחד
const { docState } = await import('ky/src/ctx/doc.js')
const { userPrefs } = await import('ky/src/ctx/prefs.js')
const { runCommand } = await import('ky/src/commands.js')
const T = await import('ky/src/commands/titlepage.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { slimJSON } = await import('ky/src/doc/lateattrs.js')
const { layoutDocument } = await import('ky/src/layout/layout.js')
const { standardPrint } = await import('ky/src/ui/pages/standardprint.js')
const { newId } = await import('ky/src/util.js')
const { DOMParser: PMParser, DOMSerializer } = await import('prosemirror-model')
const { TextSelection } = await import('prosemirror-state')
const { undo } = await import('prosemirror-history')
const w = ms => new Promise(r => setTimeout(r, ms))
const o = {}
const v = docState.view
const P = n => S.nodes.paragraph.create({ id: newId() }, S.text('טקסט הגוף של החיבור. '.repeat(n)))
const at = pos => v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, pos)))
const titles = () => v.state.doc.children.filter(n => n.type.name === 'title_page')
v.dispatch(v.state.tr.replaceWith(0, v.state.doc.content.size, [P(60), P(60)]))

// ---------- הוספה, שינוי וביטול ----------
at(v.state.doc.content.size - 2)
const before = JSON.stringify(v.state.doc)
T.insertTitle({ look: 'frame', art: { frame: 'laurel', head: 'head-crown', tail: 'tail-spray' } })
o.inserted = titles().map(n => [n.attrs.look, n.attrs.art])
T.setTitleArt({ color: '#1D4E89', tail: null, place: 'spread' })
o.changed = titles()[0].attrs.art
undo(v.state, v.dispatch)
o.undoChange = titles()[0].attrs.art
undo(v.state, v.dispatch)
o.undoInsert = JSON.stringify(v.state.doc) === before
o.outside = [at(3), T.setTitleArt({ frame: 'vine' })][1]
at(v.state.doc.content.size - 2)
// at – באמצע החיבור, בין דפי טקסט, כמו בחיבורים ישנים
T.insertTitle({ look: 'plain', art: { frame: 'gate-arch', place: 'top' }, at: v.state.doc.firstChild.nodeSize })
runCommand('title_page_gate') // צורה ותיקה מחליפה את העיטור
o.oldLook = [titles()[0].attrs, v.dom.querySelector('section.titlepage').className].map(x =>
  x.id ? { ...x, id: 0 } : x
)
o.oldSaved = Object.keys(slimJSON(titles()[0].toJSON()).attrs)
o.icon = T.TITLE_LOOKS.some(l => l[2] === '⛩')
undo(v.state, v.dispatch)

// ---------- שמירה ב־HTML, וערכים זדוניים ----------
{
  const node = titles()[0],
    dom = DOMSerializer.fromSchema(S).serializeNode(node)
  const read = el =>
    PMParser.fromSchema(S).parse(Object.assign(document.createElement('div'), { innerHTML: el })).firstChild
  o.html = JSON.stringify(read(dom.outerHTML).attrs) === JSON.stringify(node.attrs)
  o.evil = read(
    `<section class="titlepage" data-art='{"frame":"vine","color":"red;background:url(x)","x":1}'><p>א</p></section>`
  ).attrs.art
  o.broken = read(`<section class="titlepage" data-art='{"fra'><p>א</p></section>`).attrs.art
}

// ---------- דפי הכתיבה ----------
await w(1200)
const look = sec => {
  const box = sec.getBoundingClientRect(),
    text = [...sec.querySelectorAll('p')].map(p => p.getBoundingClientRect())
  return {
    class: sec.className,
    drawn: sec.style.backgroundImage.startsWith('url("data:image/svg+xml,'),
    inside: text.every(r => r.top >= box.top && r.bottom <= box.bottom + 1),
    padded: parseFloat(sec.style.paddingTop) > 100 && parseFloat(sec.style.paddingRight) > 50
  }
}
const pw = (await import('ky/src/ctx/services.js')).services.pageWrite,
  sec = v.dom.querySelector('section.titlepage')
o.write = { ...look(sec), full: Math.abs(sec.offsetHeight - pw.geom().contentH) <= 1.5, pages: pw.pages.length }
const at0 = pw.pages.findIndex(
  (p, k) => k && v.state.doc.nodeAt(pw.pages[k - 1].brk?.pos ?? 0)?.type.name === 'title_page'
)
o.numbers = pw.pages.map((p, k) => [k === at0, !!pw.pageEls.get(p.uid).num.textContent].join())
window.print = () => {}
await standardPrint()
o.print = [...document.querySelectorAll('#print-root .standard-sheet')].flatMap(s =>
  [...s.querySelectorAll('section.titlepage')].map(e => [look(e).drawn, !!s.querySelector('.pw-num')?.textContent])
)
document.getElementById('print-root')?.replaceChildren()

// ---------- עמודי הספר, בשני המנועים ----------
const stage = document.body.appendChild(document.createElement('div')),
  out = document.body.appendChild(document.createElement('div'))
stage.style.cssText = out.style.cssText = 'position:absolute;left:-30000px;top:0'
for (const engine of ['lines', 'book']) {
  userPrefs.prefs.layoutEngine = engine
  const r = await layoutDocument(v.state.doc, docState.meta, stage, out),
    page = r.pages.find(p => p.querySelector('section.titlepage'))
  if (!page.isConnected) out.append(page)
  o[engine] = {
    ...look(page.querySelector('section.titlepage')),
    bare: !page.querySelector('.pnum,.phead'),
    n: r.pages.length
  }
}
return o
