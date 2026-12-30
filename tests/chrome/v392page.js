// "הגדרת עמוד" כמו ב־Word: חלון אחד לשוליים, לנייר ולפריסה, לכל החיבור או למקטע; תפריטי כיוון, גודל, טורים ומעברים; ברירת
// מחדל למסמכים חדשים; וקובץ שנשמר ונפתח שוב
const { app } = await import('ky/src/ctx.js')
const { runCommand } = await import('ky/src/commands.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const M = await import('ky/src/doc/model.js')
const F = await import('ky/src/io/fileops.js')
const PL = await import('ky/src/ui/pages/printlayout.js')
const ST = await import('ky/src/io/storage.js')
const { userPrefs } = await import('ky/src/ctx/prefs.js')
const { TextSelection } = await import('prosemirror-state')
const { undo } = await import('prosemirror-history')
const w = ms => new Promise(r => setTimeout(r, ms))
const o = {}
const T = 'והנה בגמרא מבואר שהדין כך הוא, ואף שיש מקום לומר אחרת. '
const P = (t, n = 1) => S.nodes.paragraph.create({ id: newId() }, S.text((t + ' ' + T).repeat(n)))
const open = async kids => {
  const meta = PL.applyNewDocLayout(M.newDocMeta('עמוד'))
  F.addTab(F.makeTab(S.nodes.doc.create(null, kids), meta))
  await w(700)
}
const page = () => app.meta.layout.page
const size = () => page().w + '×' + page().h + ' ' + page().size
const at = text => {
  let pos = 0
  app.view.state.doc.descendants((n, p) => {
    if (!pos && n.isText && n.text.includes(text)) pos = p + n.text.indexOf(text)
  })
  return pos
}
const caret = (a, b = a) =>
  app.view.dispatch(app.view.state.tr.setSelection(TextSelection.create(app.view.state.doc, a, b)))
const back = () => undo(app.view.state, app.view.dispatch)
// מעברי המקטע: רק מה שנקבע בהם
const breaks = () =>
  app.view.state.doc.children.flatMap((n, i) =>
    n.type.name === 'section_break'
      ? [
          i +
            ':' +
            Object.entries(n.attrs)
              .flatMap(([k, v]) => (v == null || k === 'id' ? [] : [k + '=' + v]))
              .join(' ')
        ]
      : []
  )
const dlg = () => [...document.querySelectorAll('.dlg')].at(-1)
const press = async text => {
  ;[...dlg().querySelectorAll('.dlg-foot .btn')].find(b => b.textContent === text).click()
  await w(150)
}
const panel = i => dlg().querySelectorAll('[role=tabpanel]')[i]
const put = (input, value) => {
  input.value = value
  input.dispatchEvent(new Event('input', { bubbles: true }))
  input.dispatchEvent(new Event('change', { bubbles: true }))
}

// ---------- החלון, לכל החיבור ----------
await open([P('ראשונה', 3), P('שנייה', 3)])
runCommand('page_setup')
await w(400)
o.tabs = [...dlg().querySelectorAll('.tab2')].map(b => b.textContent + (b.classList.contains('active') ? '*' : ''))
o.papers = panel(1).querySelectorAll('option').length
const paper = panel(1).querySelector('select')
put(paper, 'ספר 17×24')
o.fromList = [...panel(1).querySelectorAll('input')].map(i => i.value).join('×')
dlg().querySelector('.ps-orient.landscape input').click()
o.turned = [...panel(1).querySelectorAll('input')].map(i => i.value).join('×')
dlg().querySelector('.ps-orient.portrait input').click()
const [top] = panel(0).querySelectorAll('input[type=number]')
put(top, '31')
const [first, diff] = panel(2).querySelectorAll('input[type=checkbox]')
first.click()
diff.click()
put(panel(2).querySelectorAll('input[type=number]')[0], '9')
put([...panel(2).querySelectorAll('select')].at(-1), 'center')
await press('אישור')
const applied = () => ({
  size: size(),
  top: page().top,
  first: !!page().hdrFirst,
  diff: !!page().hdrDiffOddEven,
  edge: page().headerEdge,
  middle: app.meta.layout.body.vAlign || null
})
o.applied = applied()
back()
o.undone = applied()
// מידות שלא משאירות מקום לטקסט: החלון נשאר, עם הסבר
runCommand('standard_page')
await w(300)
o.margins = dlg().querySelector('.tab2.active').textContent
put(panel(1).querySelector('[data-k=w]'), '50')
await press('אישור')
o.small = !dlg().querySelector('.ps-error').hidden && page().w === 210
await press('ביטול')

// ---------- כיוון וגודל בלי מקטעים: כל החיבור ----------
runCommand('orient_landscape')
o.landscape = size()
runCommand('orient_portrait')
o.portrait = size()

// ---------- מקטעים ----------
await open([P('אחת', 2), P('שתיים', 2), P('שלוש', 2)])
caret(at('שתיים'))
runCommand('section_next')
o.next = breaks()
caret(at('שלוש'))
runCommand('section_odd')
o.odd = breaks()
// לרוחב – רק המקטע שבו הסמן
caret(at('שתיים') + 3)
runCommand('orient_landscape')
o.onlyHere = [size(), ...breaks()]
// דפי הכתיבה במידה אחת, ולכן נאמר איפה הדף הזה נראה
o.told = [...document.querySelectorAll('.toast')].some(t => t.textContent.includes('הדף של המקטע נקבע'))
back()
o.onlyHereUndone = breaks()
runCommand('orient_landscape')
// החלון נפתח על המקטע, ומה שזהה לחיבור לא נכתב
runCommand('standard_page')
await w(300)
const scope = () => dlg().querySelector('.ps-scope select')
o.scope = [scope().value, [...scope().options].map(x => x.value).join()]
put(panel(0).querySelectorAll('input[type=number]')[1], '44')
await press('אישור')
o.sectionMargins = [page().bottom, ...breaks()]
// ואותו מקטע חוזר להיות כמו כולם כשבוחרים "כל החיבור"
runCommand('page_setup')
await w(300)
put(scope(), 'doc')
put(panel(1).querySelector('select'), 'A5')
await press('אישור')
o.whole = [size(), ...breaks()]
back()
o.wholeUndone = [size(), ...breaks()]
// נשמר ונפתח
const file = JSON.stringify(ST.serializeTab(app.tab, app.view.state)),
  again = ST.parseFile(file)
o.saved = again.doc.eq(app.view.state.doc) && !again.copyOnly
// חיבור בלי החידושים נשאר בלי השדות שלהם בקובץ
await open([P('א'), S.nodes.section_break.create({ id: 's' }), P('ב')])
o.slim = Object.keys(ST.serializeTab(app.tab, app.view.state).doc.content[1].attrs).join()

// הטקסט המסומן נעשה מקטע לעצמו
await open([P('לפני'), P('מסומן'), P('אחרי')])
caret(at('מסומן') + 1, at('מסומן') + 4)
runCommand('page_setup')
await w(300)
put(scope(), 'sel')
dlg().querySelector('.ps-orient.landscape input').click()
await press('אישור')
o.selection = [app.view.state.doc.children.map(n => n.type.name[0]).join(''), ...breaks()]
// המקטע הראשון לבדו: מעבר מקטע בראש החיבור
caret(at('לפני'))
runCommand('orient_landscape')
o.firstSection = breaks()

// ---------- טורים ומעברים ----------
await open([P('אחת'), P('שתיים')])
runCommand('doc_cols_2')
await w(300)
o.cols = app.meta.layout.body.columns
caret(at('אחת') + 5)
runCommand('section_cont')
o.split = app.view.state.doc.children.map(n => n.type.name.slice(0, 4)).join()

// ---------- ברירת מחדל ----------
runCommand('page_setup')
await w(300)
put(panel(1).querySelector('select'), 'ספר 16×23.5')
await press('קביעה כברירת מחדל')
await press('קביעה')
await press('ביטול')
const fresh = PL.applyNewDocLayout(M.newDocMeta('חדש')).layout.page
o.newDocs = [fresh.w, fresh.h, fresh.size, size()]
userPrefs.prefs.newDocDesign = null
o.cleared = PL.applyNewDocLayout(M.newDocMeta('חדש')).layout.page.w

// ---------- הרצועה ----------
document.querySelector('.rtab[data-tab=page]').click()
await w(300)
const button = name =>
  [...document.querySelectorAll('.rb')].find(b => (b.getAttribute('aria-label') || b.title) === name)
const items = async name => {
  button(name).click()
  await w(100)
  const rows = [...document.querySelectorAll('.menu .mi')].map(r => r.querySelector('.mi-label').firstChild.data)
  const notes = document.querySelectorAll('.menu .mi-note').length
  return { rows, notes }
}
o.orient = (await items('כיוון')).rows
document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
o.breaks = await items('מעברים')
const sizes = await items('גודל')
o.sizes = [sizes.rows.length, sizes.rows.at(-1)]
;[...document.querySelectorAll('.menu .mi')].find(r => r.textContent.startsWith('A5')).click()
await w(200)
o.picked = size()
o.errors = app.errors.length
return o
