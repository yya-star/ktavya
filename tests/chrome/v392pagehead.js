// כותרות העמוד: הגלריה ברצועה, החלון (שורות, עיצוב לכל אזור, תמונה, עמוד ראשון, מרחק מהקצה), לחיצה כפולה על הכותרת
// בעמוד, מספר העמוד, וכותרות אחרות במקטע
const { app } = await import('ky/src/ctx.js')
const { runCommand } = await import('ky/src/commands.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const M = await import('ky/src/doc/model.js')
const F = await import('ky/src/io/fileops.js')
const PL = await import('ky/src/ui/pages/printlayout.js')
const ST = await import('ky/src/io/storage.js')
const { fillZone, ZONE_FIELDS } = await import('ky/src/doc/headers.js')
const { documentFields } = await import('ky/src/doc/headerfields.js')
const { hebrewDate } = await import('ky/src/doc/hebrewdate.js')
const { TextSelection } = await import('prosemirror-state')
const w = ms => new Promise(r => setTimeout(r, ms))
const o = {}
const T = 'והנה בגמרא מבואר שהדין כך הוא, ואף שיש מקום לומר אחרת. '
const P = n => S.nodes.paragraph.create({ id: newId() }, S.text(T.repeat(n)))
const H = t => S.nodes.heading.create({ id: newId(), level: 1 }, S.text(t))
const meta = PL.applyNewDocLayout(M.newDocMeta('ספר הבדיקה'))
const doc = S.nodes.doc.create(null, [
  H('פרק א'),
  ...Array.from({ length: 24 }, () => P(5)),
  S.nodes.section_break.create({ id: newId() }),
  H('פרק ב'),
  P(3)
])
F.addTab(F.makeTab(doc, meta))
await w(1200)
const pw = app.pageWrite,
  page = () => app.meta.layout.page,
  last = () => pw.pages.length - 1
const text = e => (e ? [...e.children].map(x => x.innerText.replace(/\s*\n\s*/g, '⏎')).join('/') : '')
const head = k => text((k ? pw.pageEls.get(pw.pages[k - 1].uid).top : pw.firstHeader).querySelector('.pw-head'))
const foot = k => {
  const { num } = pw.pageEls.get(pw.pages[k].uid)
  return num.children.length ? text(num) : num.textContent
}
const dlg = () => [...document.querySelectorAll('.dlg')].at(-1)
const press = async t => {
  ;[...dlg().querySelectorAll('.dlg-foot .btn')].find(b => b.textContent === t).click()
  await w(700)
}
const put = (input, value, type = 'input') => {
  input.value = value
  input.dispatchEvent(new Event(type, { bubbles: true }))
}
const inputs = kind => [...dlg().querySelectorAll(`.hfz-block[data-kind=${kind}] input`)]
const caret = pos => app.view.dispatch(app.view.state.tr.setSelection(TextSelection.create(app.view.state.doc, pos)))

// ---------- הגלריה ----------
document.querySelector('.rtab[data-tab=insert]').click()
await w(300)
document.querySelector('[data-tool=headerlooks]').click()
await w(150)
o.cards = [...document.querySelectorAll('.hl-card')].map(c => c.dataset.look).join(' ')
document.querySelector('[data-look="top.book"]').click()
await w(700)
o.book = { heads: [head(0), head(1)], panel: !!document.querySelector('.hl-panel'), foot: foot(0) }
runCommand('undo')
await w(700)
o.undone = [!!page().hfZones, head(0)]
document.querySelector('[data-tool=footerlooks]').click()
await w(150)
document.querySelector('[data-look="bottom.of"]').click()
await w(700)
o.of = foot(1)

// ---------- מספר עמוד ----------
const place = async id => {
  runCommand(id)
  await w(500)
  return [head(0), foot(0), head(1), foot(1)].join(' | ')
}
o.top = await place('pagenum_top')
o.outer = await place('pagenum_bottom_outer')
o.none = await place('pagenum_remove')
o.bottom = await place('pagenum_bottom')
runCommand('pagenum_format')
await w(400)
const numbering = dlg().querySelectorAll('.pn-dlg .frm')[1]
put(numbering.querySelector('select'), 'ROMAN', 'change')
put(numbering.querySelector('input[type=number]'), '4', 'change')
o.sample = dlg().querySelector('.pn-sample').innerText.trim().split(/\s+/).join(' ')
await press('אישור')
o.format = foot(1)

// ---------- החלון ----------
runCommand('header_edit')
await w(400)
o.focus = document.activeElement.getAttribute('aria-label')
const [, topMid] = inputs('odd')
put(topMid, 'ישיבת ')
topMid.setSelectionRange(6, 6)
put(dlg().querySelector('.hfz-tools select'), '{שם}', 'change')
const tool = name => dlg().querySelector(`.hfz-cell [aria-label="${name}"]`)
tool('מודגש').click()
put(tool('גודל האותיות באזור, בנקודות'), '16', 'change')
put(tool('צבע האזור'), '#aa2200')
dlg().querySelector('.hfz-block[data-kind=odd] .hfz-more').click()
put(inputs('odd')[4], '{תאריך עברי}')
// תמונה באזור הימני
inputs('odd')[0].focus()
const canvas = Object.assign(document.createElement('canvas'), { width: 80, height: 40 })
canvas.getContext('2d').fillRect(0, 0, 60, 40)
const blob = await new Promise(r => canvas.toBlob(r)),
  files = new DataTransfer()
files.items.add(new File([blob], 'סמל.png', { type: 'image/png' }))
const picker = dlg().querySelector('.hfz-cell input[type=file]')
picker.files = files.files
picker.dispatchEvent(new Event('change'))
await w(400)
o.picSize = [...dlg().querySelectorAll('.hfz-pic-size input')].map(i => i.value).join()
o.preview = dlg().querySelectorAll('.hfz-prev img, .hfz-prev .hfz-line').length
// עמוד ראשון שונה
dlg().querySelectorAll('.hfz-opts input')[1].click()
put(inputs('first')[1], 'פותח')
put(dlg().querySelector('.hfz-edge input'), '15', 'change')
await press('החלה')
const today = hebrewDate(new Date())
o.heads = [head(0), head(1).replace(today, 'היום'), head(last())]
const h1 = pw.pageEls.get(pw.pages[0].uid).top.querySelector('.pw-head'),
  mid = h1.children[1],
  style = getComputedStyle(mid)
o.look = [style.fontWeight, style.color, Math.round(parseFloat(style.fontSize) * 0.75)].join(' ')
const img = h1.querySelector('img').getBoundingClientRect()
o.image = [img.width, img.height].map(v => Math.round((v / pw.ratio() / 96) * 25.4)).join('×')
// הכותרת במרחק שנקבע, והטקסט נדחק מתחתיה
const topOf = pw.pageTop(1),
  mm = y => Math.round(((y - topOf) / pw.ratio() / 96) * 25.4),
  body = pw.geom().top / (96 / 25.4)
o.place = {
  edge: mm(h1.getBoundingClientRect().top),
  below: body > mm(h1.getBoundingClientRect().bottom),
  margin: page().top
}
o.date = /^[א-ת]{1,2}[׳״]?[א-ת]? ב?[א-ת׳״ ]+ תש/.test(today)

// ---------- עמודי הספר ----------
app.ui.setView('pages')
await w(2500)
const r = app.pv.state.result,
  sheet = r.pages[1],
  box = sheet.querySelector('.phead')
o.bookHead = text(box).replace(today, 'היום')
const scale = sheet.getBoundingClientRect().width / 793.7
o.bookFits =
  sheet.querySelector('.flow-bodybox').getBoundingClientRect().top >= box.getBoundingClientRect().bottom - 0.5 &&
  Math.round((box.getBoundingClientRect().top - sheet.getBoundingClientRect().top) / scale / (96 / 25.4)) === 15
o.engine = r.engine
// לחיצה כפולה על מספר העמוד בחלונית
sheet
  .querySelector('.pnum')
  .dispatchEvent(
    new MouseEvent('dblclick', { bubbles: true, cancelable: true, clientX: sheet.getBoundingClientRect().left + 5 })
  )
await w(400)
o.fromBook = [document.activeElement.getAttribute('aria-label'), app.prefs.view]
await press('ביטול')
app.ui.setView('write')
await w(600)

// ---------- לחיצה כפולה בדפי הכתיבה ----------
pw.gotoPage(1)
await w(200)
const area = pw.pageEls.get(pw.pages[0].uid).top,
  a = area.getBoundingClientRect()
area.dispatchEvent(
  new MouseEvent('dblclick', { bubbles: true, cancelable: true, clientX: a.right - 20, clientY: a.top + 20 })
)
await w(400)
// הכותרת נפתחת לכתיבה במקומה (v439headedit.js), ומשם אל החלון
o.onPage = [document.activeElement.getAttribute('aria-label'), !!document.querySelector('.pw-hfedit')]
;[...document.querySelectorAll('.hfe-bar button')].find(b => b.textContent === 'אפשרויות…').click()
await w(400)
o.fromPage = document.activeElement.getAttribute('aria-label')
o.scopes = [...(dlg().querySelector('.hfz-scope select')?.options || [])].map(x => x.textContent).join()
await press('ביטול')

// ---------- כותרות למקטע ----------
caret(app.view.state.doc.content.size - 5)
runCommand('header_footer')
await w(300)
put(dlg().querySelector('.hfz-scope select'), 'section', 'change')
await w(400)
o.title = dlg().getAttribute('aria-label')
dlg().querySelectorAll('.hfz-opts input')[1].click()
put(inputs('odd')[1], 'נספח')
put(inputs('odd')[4], '')
put(inputs('odd')[2], '{עמוד}')
await press('החלה')
o.section = [head(1).replace(today, 'היום'), head(last()).replace(/⏎$/, '')]
const saved = ST.parseFile(JSON.stringify(ST.serializeTab(app.tab, app.view.state)))
o.saved = !!saved.doc.children.find(n => n.attrs.hf)?.attrs.hf.hfZones && !saved.copyOnly
// "קישור למקטע הקודם"
runCommand('header_footer')
await w(300)
put(dlg().querySelector('.hfz-scope select'), 'section', 'change')
await w(400)
await press('קישור למקטע הקודם')
o.linked = head(last()).includes('פותח')

// ---------- שדה בתוך הטקסט ----------
caret(app.view.state.doc.content.size - 1)
runCommand('page_of_field')
await w(900)
o.field = app.view.dom.querySelector('p:last-of-type').innerText.slice(-20)
o.pages = pw.pages.length

// ---------- השדות ----------
const values = {
  ...documentFields({ title: 'ש', settings: { props: { author: 'מ' } } }),
  page: '1',
  pages: '2',
  chapter: 'פ',
  h1: 'א',
  h2: 'ב'
}
o.fields = [ZONE_FIELDS.length, ZONE_FIELDS.filter(([token]) => fillZone(token, values)).length]
o.author = fillZone('{מחבר}', values)
o.errors = app.errors.length
return o
