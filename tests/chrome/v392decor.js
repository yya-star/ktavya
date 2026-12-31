// רקע העמוד בדפי הכתיבה: סימן מים, צבע, גבולות ומספרי שורות – דרך הפקודות והחלונות, בלי עימוד חוזר, עם ביטול ושמירה;
// פסקה בלי מספור, העתקה, שוליים מראה, עלון, חיבור ריק וקווי רשת
const { app } = await import('ky/src/ctx.js')
const { events } = await import('ky/src/ctx/events.js')
const { services } = await import('ky/src/ctx/services.js')
const { docState } = await import('ky/src/ctx/doc.js')
const { runCommand, commands } = await import('ky/src/commands.js')
const { applyDecor } = await import('ky/src/commands/pagedecor.js')
const M = await import('ky/src/doc/model.js')
const D = await import('ky/src/doc/pagedecor.js')
const F = await import('ky/src/io/fileops.js')
const ST = await import('ky/src/io/storage.js')
const PL = await import('ky/src/ui/pages/printlayout.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const { TextSelection, NodeSelection } = await import('prosemirror-state')
const { DOMSerializer, DOMParser: PMParser } = await import('prosemirror-model')
const { undo, redo } = await import('prosemirror-history')
const w = ms => new Promise(r => setTimeout(r, ms))
const pw = services.pageWrite,
  o = {}
const T = 'והנה בגמרא מבואר שהדין כך הוא, ואף שיש מקום לומר אחרת, מכל מקום העיקר כדברי הראשונים. '
const P = (n, a = {}) => S.nodes.paragraph.create({ id: newId(), ...a }, n ? S.text(T.repeat(n)) : null)
const H = t => S.nodes.heading.create({ id: newId(), level: 1 }, S.text(t))
const note = () => S.nodes.note.create({ id: newId(), sys: 's4' }, S.text('ביאור קצר'))
const table = () =>
  S.nodes.table.create({ id: newId() }, [
    S.nodes.table_row.create(null, [S.nodes.table_cell.create(null, P(1)), S.nodes.table_cell.create(null, P(1))])
  ])
const open = async (kids, change = () => {}) => {
  const meta = PL.applyNewDocLayout(M.newDocMeta('רקע'))
  change(meta)
  F.addTab(F.makeTab(S.nodes.doc.create(null, kids), meta))
  app.ui.writeLayout('pages')
  for (let i = 0, was = '', same = 0; i < 100 && same < 4; i++) {
    await w(80)
    const now = pw.pages.length + '/' + pw.lastMs
    same = now === was ? same + 1 : 0
    was = now
  }
}
const at = (i, inside = 1) => {
  let pos = 0
  for (let k = 0; k < i; k++) pos += app.view.state.doc.child(k).nodeSize
  return pos + inside
}
const caret = i => app.view.dispatch(app.view.state.tr.setSelection(TextSelection.create(app.view.state.doc, at(i, 3))))
const sheets = () => [...document.querySelectorAll('.pw-sheets > .pw-sheet')]
const numbers = () => sheets().map(s => [...s.querySelectorAll('.pgd-lines > i')].map(i => +i.dataset.n))
const spans = () => numbers().map(a => (a.length ? a[0] + '–' + a.at(-1) + ' (' + a.length + ')' : '–'))
const log = []
for (const e of ['pagewrite', 'layout', 'meta', 'decor']) events.on(e, () => log.push(e))

// ---------- פקודות, ובלי עימוד חוזר ----------
const para = S.nodes.paragraph.create({ id: newId() }, [S.text(T), note(), S.text(T)])
await open([H('פרק ראשון'), para, P(3), table(), P(0), ...Array.from({ length: 18 }, (_, i) => P(2 + (i % 3)))])
o.pages = pw.pages.length
o.offAtFirst = !document.querySelector('.pw-sheets') && !docState.meta.settings.decor
log.length = 0
runCommand('watermark_draft')
runCommand('line_numbers_cont')
applyDecor('border', { ...D.BORDER, style: 'double', width: 1.5, color: '#1d4e89' })
applyDecor('color', { c: '#f3eee2', print: false })
await w(700)
o.events = log.join(' ')
const first = sheets()[0]
o.sheet = {
  all: sheets().length === o.pages,
  mark: first.querySelector('.pgd-text').dataset.text,
  slant: getComputedStyle(first.querySelector('.pgd-text')).transform.startsWith('matrix(0.70'),
  soft: getComputedStyle(first.querySelector('.pgd-text')).opacity,
  color: getComputedStyle(first.querySelector('.pgd-bg')).backgroundColor,
  border: first.querySelectorAll('.pgd-border path').length,
  // הרקע לא נכנס לטקסט של העמוד ולא לוכד לחיצות
  noText: first.textContent === '',
  passive: getComputedStyle(first.querySelector('.pgdecor')).pointerEvents
}
o.active = ['watermark_draft', 'watermark_secret', 'page_borders', 'line_numbers_cont', 'line_numbers_none'].map(
  id => id + ':' + !!commands.get(id).active()
)

// ---------- מספרי השורות: הגוף בלבד, ליד השורה ומימין לטקסט ----------
o.lines = spans()
const seq = numbers().flat()
o.sequence = seq.every((n, i) => n === i + 1)
const words = [...app.view.dom.children].filter(e => /^(P|H1)$/.test(e.tagName))
const lineTops = e => {
  const range = document.createRange()
  range.selectNodeContents(e)
  return new Set([...range.getClientRects()].filter(r => r.height > 8 && r.width).map(r => Math.round(r.top / 8))).size
}
const label = n => sheets()[0].querySelector(`.pgd-lines > i[data-n="${n}"]`).getBoundingClientRect()
const headBox = words[0].getBoundingClientRect(),
  one = label(1)
o.place = {
  byHeading: Math.abs((one.top + one.bottom) / 2 - (headBox.top + headBox.bottom) / 2) < 6,
  right: one.left > headBox.right,
  inPage: label(10).right <= sheets()[0].getBoundingClientRect().right
}
// פסקה בלי מספור יוצאת מהספירה, והשאר מצטמצם
const before = seq.length
caret(2)
const skipped = lineTops(app.view.nodeDOM(at(2, 0)))
runCommand('line_numbers_skip')
await w(900)
o.skip = {
  attr: app.view.state.doc.child(2).attrs.noLineNum,
  fewer: before - numbers().flat().length === skipped,
  active: commands.get('line_numbers_skip').active(),
  dom: app.view.nodeDOM(at(2, 0)).dataset.noln
}
// העתקה והדבקה דרך HTML שומרות את הסימון
const box = document.createElement('div')
box.append(DOMSerializer.fromSchema(S).serializeNode(app.view.state.doc.child(2)))
o.copied = PMParser.fromSchema(S).parse(box).firstChild.attrs.noLineNum
runCommand('line_numbers_skip')
await w(600)
o.skipOff = app.view.state.doc.child(2).attrs.noLineNum === null && numbers().flat().length === before
// בעמוד מחדש, מ־5, כל שורה חמישית
applyDecor('lines', { mode: 'page', start: 5, by: 5, dist: 9 })
await w(200)
o.byPage = numbers().map(a => a.slice(0, 3).join(','))
o.dist = Math.round((label(5).left - words[1].getBoundingClientRect().right) / pw.ratio() / (96 / 25.4))

// ---------- ביטול, חזרה ושמירה ----------
log.length = 0
undo(app.view.state, app.view.dispatch)
await w(150)
const undone = D.decorOf(docState.meta).lines.mode
redo(app.view.state, app.view.dispatch)
await w(150)
o.undo = { undone, again: D.decorOf(docState.meta).lines.mode, drawn: numbers()[0][0], events: log.join(' ') }
caret(5)
runCommand('line_numbers_skip')
const file = JSON.stringify(ST.serializeTab(docState.tab)),
  saved = ST.parseFile(file)
o.saved = {
  decor: JSON.stringify(saved.meta.settings.decor) === JSON.stringify(docState.meta.settings.decor),
  para: saved.doc.child(5).attrs.noLineNum,
  slim: (file.match(/noLineNum/g) || []).length
}

// ---------- החלונות ----------
const dlg = () => document.querySelector('.dlg')
const ok = async () => {
  dlg().querySelector('.dlg-foot .pri').click()
  await w(250)
}
const choose = (select, value) => {
  select.value = value
  select.dispatchEvent(new Event('change', { bubbles: true }))
}
const fieldOf = name => {
  const l = [...dlg().querySelectorAll('.frm label.l')].find(x => x.textContent.trim() === name)
  return dlg().querySelector(`[aria-labelledby="${l.id}"]`) || l.nextElementSibling
}
runCommand('watermark_custom')
await w(500)
const textField = fieldOf('טקסט')
textField.value = 'לעיון בלבד'
textField.dispatchEvent(new Event('input', { bubbles: true }))
choose(fieldOf('גודל'), '72')
choose(fieldOf('כיוון'), 'flat')
o.preview = dlg().querySelector('.dcp-page .pgd-text').dataset.text
await ok()
const mark = sheets()[0].querySelector('.pgd-text')
o.markDialog = { ...D.decorOf(docState.meta).mark, px: mark.style.fontSize, flat: !mark.classList.contains('slant') }
runCommand('watermark_custom')
await w(400)
dlg().querySelector('input[value=pic]').click()
dlg().querySelector('.dlg-foot .pri').click()
await w(150)
o.needsPicture = !!dlg()
dlg().querySelector('input[value=none]').click()
await ok()
o.markGone = !D.decorOf(docState.meta).mark && !document.querySelector('.pgd-text') && !dlg()

// הסגנון נבחר בגלריה: פותחים קבוצה אחרי קבוצה עד שהוא נמצא
const pickStyle = style => {
  for (const tab of dlg().querySelectorAll('.gal-filter')) {
    tab.click()
    const tile = dlg().querySelector(`.gal-card[data-id="${style}"]`)
    if (tile) return tile.click()
  }
}
runCommand('page_borders')
await w(400)
dlg().querySelector('[data-kind=custom]').click()
for (const side of ['r', 'l']) dlg().querySelector(`[data-side=${side}] input`).click()
pickStyle('thickthin')
choose(fieldOf('עובי').matches('select') ? fieldOf('עובי') : fieldOf('עובי').querySelector('select'), '3')
choose(fieldOf('חל על'), 'notFirst')
choose(fieldOf('המרחק נמדד'), 'text')
await ok()
o.borderDialog = D.decorOf(docState.meta).border
o.borderPages = sheets().map(s => s.querySelectorAll('.pgd-border path').length)
runCommand('page_borders')
await w(400)
pickStyle('vine')
o.ornament = [...dlg().querySelectorAll('.dcp-kind')].map(b => b.dataset.kind + (b.disabled ? '-' : '+')).join(' ')
await ok()
o.ornate = [D.decorOf(docState.meta).border.sides, D.decorOf(docState.meta).border.width]

runCommand('line_numbers_options')
await w(400)
const [mode, start, by] = dlg().querySelectorAll('.frm select, .frm input')
choose(mode, 'section')
choose(start, '3')
choose(by, '2')
await ok()
o.linesDialog = D.decorOf(docState.meta).lines
runCommand('line_numbers_none')
o.linesOff = !D.decorOf(docState.meta).lines && !document.querySelector('.pgd-lines')

runCommand('page_color')
await w(400)
dlg().querySelector('.dcp-color').click()
dlg().querySelector('.chk-row input').click()
await ok()
o.colorDialog = D.decorOf(docState.meta).color
runCommand('page_color_print')
o.colorPrint = D.decorOf(docState.meta).color.print

// ---------- מקטעים, שוליים מראה, דף שער ----------
await open(
  [
    S.nodes.title_page.create({ id: newId() }, [P(1)]),
    ...Array.from({ length: 16 }, () => P(3)),
    S.nodes.section_break.create({ id: newId(), start: 'page' }),
    ...Array.from({ length: 4 }, () => P(2))
  ],
  meta => Object.assign(meta.layout.page, { mirror: true, inner: 36, outer: 14 })
)
applyDecor('lines', { ...D.LINES, mode: 'section' })
applyDecor('border', { ...D.BORDER, on: 'notFirst' })
runCommand('watermark_secret')
await w(300)
o.sections = {
  lines: spans(),
  borders: sheets().map(s => !!s.querySelector('.pgd-border')),
  marks: sheets().every(s => s.querySelector('.pgd-text'))
}
// סימן המים במרכז הטקסט, גם בעמוד שהשוליים שלו התחלפו
const ed = app.view.dom.getBoundingClientRect(),
  pad = getComputedStyle(app.view.dom)
const middle = (ed.left + parseFloat(pad.paddingLeft) + ed.right - parseFloat(pad.paddingRight)) / 2
o.mirror = sheets().map(s => {
  const r = s.querySelector('.pgd-text').getBoundingClientRect()
  return Math.abs((r.left + r.right) / 2 - middle) < 2
})

// ---------- הקלדה מעדכנת את המספרים ----------
await open([P(1), P(1), P(1)])
runCommand('line_numbers_cont')
const was = numbers().flat().length
caret(0)
app.view.dispatch(app.view.state.tr.insertText(T.repeat(2)))
await w(900)
o.typed = numbers().flat().length > was

// ---------- מקומות לא רגילים ----------
await open([S.nodes.paragraph.create({ id: newId() })])
o.empty = runCommand('line_numbers_skip') !== false && !!app.view.state.doc.firstChild.attrs.noLineNum
runCommand('line_numbers_cont')
runCommand('watermark_urgent')
o.emptySheets = [sheets().length, numbers().flat().length]
await open([H('כותרת'), S.nodes.divider.create({ id: newId() }), P(1)])
app.view.dispatch(app.view.state.tr.setSelection(NodeSelection.create(app.view.state.doc, at(1, 0))))
runCommand('line_numbers_skip')
o.onDivider = app.view.state.doc.children.map(n => n.attrs.noLineNum ?? null)
const leaflet = M.newDocMeta('עלון')
leaflet.leaflet = { v: 1, pages: 1, frames: [] }
o.leaflet = D.decorOf({ ...leaflet, settings: { decor: { mark: D.TEXT_MARK } } }).mark
await open([P(1)])
runCommand('view_grid')
o.grid = [getComputedStyle(pw.paper).backgroundImage.includes('gradient'), commands.get('view_grid').active()]
runCommand('view_grid')
o.gridOff = !getComputedStyle(pw.paper).backgroundImage.includes('gradient')
// בכתיבה רציפה אין עמודים, והצבע הוא של כל הדף
applyDecor('color', { c: '#dceaf7' })
app.ui.writeLayout('flow')
await w(300)
o.flow = getComputedStyle(pw.paper).backgroundColor
app.ui.writeLayout('pages')

// ---------- ערכים שבורים מקובץ לא נכנסים ל־CSS ול־XML ----------
o.clean = D.cleanDecor({
  mark: { kind: 'text', text: 'א\u0001"><b', font: 'x";}', size: 'zz', color: 'red' },
  border: { style: 'evil', width: 900, color: '#12', sides: 'xt', dist: { t: -4, r: 99 }, on: 'no' },
  color: { c: 'url(x)' },
  lines: { mode: 'page', start: -3, by: 0, dist: 'a' }
})
o.cleanPicture = D.cleanDecor({ mark: { kind: 'pic', src: 'data:image/svg+xml,<svg/>', w: 5, h: 5 } }).mark
return o
