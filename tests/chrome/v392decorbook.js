// רקע העמוד ומספרי השורות בעמודי הספר: מנוע השורות, המנוע הקודם והמנוע הישן, טורים, מקטעים, עמוד ריק, הדפסה,
// הפקה לדפוס, חוברת ותצוגה מקדימה. בכל מנוע כל שורה של הגוף מקבלת מספר לידה, ושינוי ברקע לא מעמד שוב
const { app } = await import('ky/src/ctx.js')
const { events } = await import('ky/src/ctx/events.js')
const { editorHooks } = await import('ky/src/ctx/editor.js')
const { docState } = await import('ky/src/ctx/doc.js')
const { runCommand } = await import('ky/src/commands.js')
const { applyDecor } = await import('ky/src/commands/pagedecor.js')
const M = await import('ky/src/doc/model.js')
const D = await import('ky/src/doc/pagedecor.js')
const F = await import('ky/src/io/fileops.js')
const PL = await import('ky/src/ui/pages/printlayout.js')
const B = await import('ky/src/ui/pages/booklet.js')
const { standardPrint } = await import('ky/src/ui/pages/standardprint.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const o = {}
const T = 'והנה בגמרא מבואר שהדין כך הוא, ואף שיש מקום לומר אחרת, מכל מקום העיקר כדברי הראשונים. '
const P = (n, a = {}) => S.nodes.paragraph.create({ id: newId(), ...a }, n ? S.text(T.repeat(n)) : null)
const note = () => S.nodes.note.create({ id: newId(), sys: 's4' }, S.text(T.repeat(2)))
const withNote = () => S.nodes.paragraph.create({ id: newId() }, [S.text(T), note(), S.text(T)])
const cell = () => S.nodes.table_cell.create(null, P(1))
const body = () => [
  S.nodes.heading.create({ id: newId(), level: 1 }, S.text('פרק ראשון')),
  withNote(),
  P(3, { noLineNum: true }),
  P(0),
  S.nodes.table.create({ id: newId() }, [S.nodes.table_row.create(null, [cell(), cell()])]),
  S.nodes.bullet_list.create({ id: newId() }, [S.nodes.list_item.create(null, P(2))]),
  ...Array.from({ length: 14 }, (_, i) => P(2 + (i % 3)))
]
const result = () => app.pv.state.result
const pages = () => result().els
const log = []
for (const e of ['layout', 'meta', 'decor']) events.on(e, () => log.push(e))
const open = async (engine, kids, change = () => {}) => {
  app.prefs.layoutEngine = engine
  const meta = PL.applyNewDocLayout(M.newDocMeta('רקע'))
  change(meta)
  F.addTab(F.makeTab(S.nodes.doc.create(null, kids), meta))
  app.ui.setView('split')
  await w(300)
  await app.pv.run(true)
  for (let i = 0; i < 60 && (app.pv.state.running || !result()); i++) await w(100)
  await w(300)
}
const numbers = page => [...page.querySelectorAll(':scope > .pgd-lines > i')].map(i => +i.dataset.n)
const spans = () =>
  pages()
    .map(numbers)
    .map(a => (a.length ? a[0] + '–' + a.at(-1) : '–'))
// כל שורה שממוספרת עומדת מול מספר, והמספר מימין לטור שלה
const check = page => {
  const labels = [...page.querySelectorAll('.pgd-lines > i')].map(i => i.getBoundingClientRect())
  const range = document.createRange(),
    middle = r => (r.top + r.bottom) / 2
  let lines = 0,
    missing = 0
  for (const blk of page.querySelectorAll('.blk:not([data-noln])')) {
    if (blk.closest('table')) continue
    const win = blk.closest('.bodywin')?.getBoundingClientRect()
    range.selectNodeContents(blk)
    for (const r of blk.querySelector('.ln')
      ? [...blk.querySelectorAll('.ln')].map(x => x.getBoundingClientRect())
      : range.getClientRects()) {
      if (r.width < 4 || (win && (middle(r) < win.top || middle(r) > win.bottom))) continue
      lines++
      if (!labels.some(l => Math.abs(middle(l) - middle(r)) < r.height * 0.75 && l.left >= r.right - 1)) missing++
    }
  }
  return lines > 10 ? missing : 'few lines'
}
const engines = { lines: 'lines', book: 'book', classic: 'lines' }
for (const [name, engine] of Object.entries(engines)) {
  await open(engine, body(), meta => {
    // העימוד הבסיסי לא עובר במנוע הישן, ולכן עימוד תורני
    if (name === 'classic') {
      meta.settings.printLayout = false
      meta.layout.body.engine = 'classic'
    }
  })
  const kept = pages()[0]
  log.length = 0
  applyDecor('mark', { ...D.TEXT_MARK, text: 'העתק' })
  applyDecor('border', { ...D.BORDER, style: 'flowers', width: 15 })
  applyDecor('color', { c: '#e4f2d2' })
  applyDecor('lines', D.LINES)
  await w(300)
  const page = pages()[0],
    text = page.querySelector('.pgd-text').getBoundingClientRect(),
    sheet = page.getBoundingClientRect()
  o[name] = {
    engine: result().engine || (result().M ? 'classic' : 'book'),
    events: log.join(' '),
    samePage: kept === page && page.isConnected,
    layers: [...page.querySelector(':scope > .pgdecor').children].map(e => e.className).join(' '),
    behind: getComputedStyle(page).isolation + getComputedStyle(page.querySelector('.pgdecor')).zIndex,
    marks: pages().every(p => p.querySelector('.pgd-text')),
    centered: Math.abs((text.top + text.bottom) / 2 - (sheet.top + sheet.bottom) / 2) < sheet.height * 0.05,
    lines: spans(),
    missing: pages().slice(0, 1).map(check),
    // כמו בדפי הכתיבה, עד הבדלים של שבירת שורות
    total: pages().flatMap(numbers).length
  }
  // עימוד חוזר אחרי שינוי בטקסט שומר על הרקע ומעדכן את המספרים
  const view = app.view
  view.dispatch(view.state.tr.insertText(T.repeat(3), 3))
  await app.pv.run(true)
  o[name].after = pages().flatMap(numbers).length - o[name].total
  o[name].once = pages().every(
    p => p.querySelectorAll('.pgdecor').length === 1 && p.querySelectorAll('.pgd-lines').length === 1
  )
  applyDecor('lines', null)
  applyDecor('mark', null)
  o[name].off = pages().every(p => !p.querySelector('.pgd-lines, .pgd-text'))
}

// ---------- טורים: מספר לכל טור, גם אחרי יישור הטורים ----------
for (const engine of ['lines', 'book']) {
  await open(engine, body(), meta => (meta.layout.body.columns = 2))
  applyDecor('lines', D.LINES)
  await w(200)
  await app.pv.run(true, true)
  await w(200)
  const page = pages()[0],
    labels = [...page.querySelectorAll('.pgd-lines > i')],
    half = page.getBoundingClientRect().left + page.getBoundingClientRect().width / 2 - 10
  const side = labels.map(l => (l.getBoundingClientRect().left > half + 40 ? 'R' : 'L')).join('')
  o['cols-' + engine] = {
    order: /^R+L+$/.test(side),
    missing: check(page),
    seq: numbers(page).every((n, i) => n === i + 1)
  }
}

// ---------- מקטעים, דף שער ועמוד ריק ----------
const parts = () => [
  S.nodes.title_page.create({ id: newId() }, [P(1)]),
  ...Array.from({ length: 16 }, () => P(3)),
  S.nodes.section_break.create({ id: newId(), start: 'odd' }),
  ...Array.from({ length: 4 }, () => P(2))
]
for (const engine of ['lines', 'book']) {
  await open(engine, parts(), meta => Object.assign(meta.layout.page, { mirror: true, inner: 34, outer: 14 }))
  applyDecor('lines', { ...D.LINES, mode: 'section' })
  applyDecor('border', { ...D.BORDER, on: 'notFirst' })
  applyDecor('mark', D.TEXT_MARK)
  await w(200)
  o['sections-' + engine] = {
    lines: spans(),
    borders: pages()
      .map(p => +!!p.querySelector('.pgd-border'))
      .join(''),
    marks: pages()
      .map(p => +!!p.querySelector('.pgd-text'))
      .join('')
  }
}

// ---------- הדפסה ----------
let printed = 0
window.print = () => printed++
const shown = e => !!e && getComputedStyle(e).display !== 'none'
const sheetsOf = root => [...root.children].filter(e => e.tagName !== 'STYLE')
const describe = root => {
  const list = sheetsOf(root)
  return {
    count: list.length,
    marks: list.filter(s => s.querySelector('.pgd-text')).length,
    borders: list.filter(s => s.querySelector('.pgd-border')).length,
    numbered: list.filter(s => s.querySelector('.pgd-lines > i')).length
  }
}
await open('lines', body())
applyDecor('mark', D.TEXT_MARK)
applyDecor('border', D.BORDER)
applyDecor('lines', D.LINES)
applyDecor('color', { c: '#e4f2d2' })
await w(200)
await app.pv.print()
await w(400)
const root = document.getElementById('print-root')
o.print = describe(root)
// צבע העמוד בהדפסה רק לפי בחירה: הכלל ב־CSS של ההדפסה
o.colorRule = { screen: shown(pages()[0].querySelector('.pgd-bg')), prints: !!root.querySelector('.pgd-bg.prints') }
runCommand('page_color_print')
const preview = document.createElement('div')
preview.className = 'pp-host'
document.body.append(preview)
await app.pv.print({ into: preview, bleed: 3, marks: true })
const press = preview.querySelector('.press-sheet')
o.press = {
  ...describe(preview),
  bg: getComputedStyle(press.querySelector('.pgd-bg')).top,
  shown: shown(press.querySelector('.pgd-bg'))
}
runCommand('page_color_print')
await app.pv.print({ into: preview })
o.previewNoColor = !shown(preview.querySelector('.pgd-bg'))
const sheets = document.createElement('div')
document.body.append(sheets)
await standardPrint({ into: sheets })
o.writing = describe(sheets)
sheets.prepend(Object.assign(document.createElement('style'), { textContent: '@page{size:210mm 297mm;margin:0}' }))
B.imposeBooklet(sheets, { paper: 'a4' })
o.booklet = {
  sides: sheetsOf(sheets).length,
  marks: sheets.querySelectorAll('.booklet-half .pgd-text').length,
  whole: getComputedStyle(sheetsOf(sheets)[0]).contain
}

// ---------- חלונית העימוד כשהעימוד הוא פריסת ההדפסה ----------
preview.remove()
sheets.remove()
root.replaceChildren()
delete docState.meta.settings.plPaginate
editorHooks.metaChanged()
const pane = () => [...document.querySelectorAll('.pages-wrap .standard-sheet')]
for (let i = 0; i < 60 && !pane().length; i++) await w(150)
const sheet = pane()[0]
o.pane = { marks: !!sheet.querySelector('.pgd-text'), numbers: numbers(sheet).length > 10 }
applyDecor('mark', { ...D.TEXT_MARK, text: 'סודי' })
await w(100)
o.paneRedraw = pane()[0] === sheet && sheet.querySelector('.pgd-text').dataset.text === 'סודי'
app.prefs.layoutEngine = 'lines'
return o
