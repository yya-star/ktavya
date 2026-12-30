// רשימות – הממשק והמראה: הגלריות ברצועה, החלונות, תפריט הלחיצה הימנית והמקלדת; והתווית והטקסט באותו מקום בעורך,
// בכל מנועי העימוד ובגיליון ההדפסה
const { app } = await import('ky/src/ctx.js')
const C = await import('ky/src/commands.js')
const { services } = await import('ky/src/ctx/services.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const { TextSelection } = await import('prosemirror-state')
const { listLabels } = await import('ky/src/doc/listlabels.js')
const { MULTILEVEL, cleanLevels } = await import('ky/src/doc/listformat.js')
const { layoutDocument } = await import('ky/src/layout/layout.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const o = {}
await app.file.newDoc('plain')
await w(500)
const text = ' טקסט לדוגמה שממשיך עוד ועוד עד סוף השורה וגולש ממנה אל השורה השנייה כדי לראות איפה היא מתחילה ביחס למספר'
const p = t => S.nodes.paragraph.create({ id: newId() }, S.text(t))
const set = (...nodes) => app.view.dispatch(app.view.state.tr.replaceWith(0, app.view.state.doc.content.size, nodes))
const all = () => {
  const { doc } = app.view.state
  app.view.dispatch(app.view.state.tr.setSelection(TextSelection.create(doc, 1, doc.content.size - 1)))
}
const caret = t => {
  let pos
  app.view.state.doc.descendants((n, q) => {
    if (n.isTextblock && n.textContent.startsWith(t)) pos ??= q + 1
  })
  app.view.dispatch(app.view.state.tr.setSelection(TextSelection.create(app.view.state.doc, pos)))
}
const labels = () => listLabels(app.view.state.doc).map(l => l.label)
const $ = s => document.querySelector(s)
const click = async (e, wait = 60) => {
  e.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }))
  e.click()
  await w(wait)
}
const key = (k, target = document.activeElement, more = {}) =>
  target.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...more }))

// ---- הגלריות ----
C.runCommand('view_write')
$('.rtab[data-tab=home]')?.click()
await w(200)
const arrow = kind => $(`.ribbon [data-action-kind=${kind}] ` + (kind === 'levels' ? '.om-hierarchy' : '.om-more'))
const cells = () => [...document.querySelectorAll('.list-gallery .lg-cell')]
const cell = title => cells().find(c => c.title === title)
const links = () => [...document.querySelectorAll('.list-gallery .lg-link')].map(b => b.textContent)
const abc = () => {
  set(p('אחד'), p('שניים'), p('שלושה'))
  all()
}
app.prefs.recentBullets = []
abc()
await click(arrow('bullet'))
o.bulletGallery = [
  cells().map(c => c.title),
  links(),
  cells()
    .filter(c => c.classList.contains('on'))
    .map(c => c.title)
]
await click(cell('סימן וי'))
o.check = [labels(), !!$('.list-gallery'), app.prefs.recentBullets, C.currentList().spec.text]
await click(arrow('bullet'))
o.recent = [
  document.querySelectorAll('.list-gallery .lg-head').length,
  cells()[0].title,
  cell('סימן וי').getAttribute('aria-pressed')
]
await click(cell('ללא'))
o.none = labels()
await click(arrow('number'))
o.numberGallery = [cells().map(c => [...c.querySelectorAll('b')].map(b => b.textContent).join(' ') || c.title), links()]
await click(cell('אותיות עבריות בסוגריים'))
o.parens = labels()
// לחיצה שנייה על כפתור המספור מבטלת גם צורה שנבחרה בגלריה
await click($('.ribbon [data-action-kind=number] button'))
o.pressAgain = labels()
all()
await click(arrow('levels'))
o.levelsGallery = [cells().map(c => c.title), links()]
await click(cell('מספור משפטי: 1, 1.1, 1.1.1'))
caret('שניים')
app.view.focus()
key('Tab', app.view.dom)
caret('שלושה')
key('Tab', app.view.dom)
key('Tab', app.view.dom)
o.tab = labels()
key('Tab', app.view.dom, { shiftKey: true })
o.shiftTab = labels()
// מהמקלדת: חץ למטה פותח, החצים עוברים בין התאים, ו־Esc סוגר
const button = $('.ribbon [data-action-kind=bullet] button')
button.focus()
key('ArrowDown', button)
await w(60)
o.keyboard = [document.activeElement.title]
key('ArrowLeft')
key('ArrowDown')
o.keyboard.push(document.activeElement.title)
key('Escape')
o.keyboard.push(!!$('.list-gallery'), document.activeElement.getAttribute('aria-label'))

// ---- החלונות ----
const dlg = () => [...document.querySelectorAll('.dlg')].at(-1)
const open = async id => {
  document.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
  C.runCommand(id)
  for (let i = 0; i < 40 && !dlg(); i++) await w(50)
  await w(50)
}
const field = label => {
  const l = [...dlg().querySelectorAll('label.l')].find(x => x.textContent.startsWith(label))
  return l.nextElementSibling?.matches('input,select')
    ? l.nextElementSibling
    : l.nextElementSibling.querySelector('input,select')
}
const type = (label, value) => {
  const f = field(label)
  if (f.type === 'checkbox') return f.checked !== value && f.click()
  f.value = value
  f.dispatchEvent(new Event('input', { bubbles: true }))
  f.dispatchEvent(new Event('change', { bubbles: true }))
}
const sample = () => [...dlg().querySelectorAll('.list-sample li')].map(li => li.dataset.label)
const ok = async () => {
  dlg().querySelector('.btn.pri').click()
  await w(80)
}
const cancel = async () => {
  key('Escape')
  await w(60)
}
abc()
await open('list_bullet_new')
await click([...dlg().querySelectorAll('.list-symbols button')].find(b => b.textContent === '♦'))
type('גודל', '18')
o.bulletDialog = [dlg().querySelector('h2').textContent, sample()]
await ok()
o.bulletMade = [labels(), app.view.state.doc.firstChild.attrs.levels, app.prefs.recentBullets[0].text]
await open('list_bullet_new')
type('תו מהמקלדת', '=>')
await ok()
o.typed = labels()
abc()
await open('list_format_new')
type('סגנון המספר', 'hebrew1')
type('לפני המספר', 'סעיף ')
type('אחרי המספר', ':')
o.formatDialog = sample()
await ok()
o.formatMade = labels()
caret('שניים')
await open('list_value')
type('הערך', '15')
o.valueDialog = dlg().querySelector('.list-value').textContent
await ok()
o.valueMade = labels()
await open('list_value')
dlg().querySelectorAll('input[type=radio]')[1].click()
await ok()
o.valueContinue = labels()
await open('list_value')
type('הערך', '0')
await ok()
o.valueRefused = [!!dlg(), labels()]
await cancel()
await open('list_indents')
o.indentDialog = [field('מיקום המספר').value, field('מיקום הטקסט').value]
type('מיקום הטקסט', '3')
type('בין המספר לטקסט', 'space')
await ok()
o.indentMade = app.view.state.doc.firstChild.attrs.levels[0]
abc()
await open('list_levels')
type('להתחיל מהתבנית', 'num-heb')
await click([...dlg().querySelectorAll('.ll-levels button')][1])
type('לפני המספר', '[')
type('אחרי המספר', ']')
type('מספרי הרמות', true)
o.levelsDialog = sample()
await click([...dlg().querySelectorAll('.ll-levels button')][0])
type('להתחיל מ־', '4')
await ok()
caret('שניים')
C.runCommand('list_sink')
o.levelsMade = [labels(), app.view.state.doc.firstChild.attrs.order, app.view.state.doc.firstChild.attrs.levels[1].text]
await open('list_levels')
o.levelsAgain = [field('להתחיל מהתבנית').value, field('לפני המספר').value, field('מספרי הרמות').checked]
await cancel()
// רשימה שממשיכה את קודמתה: אישור של החלון בלי שינוי ההתחלה לא מתחיל אותה מחדש
set(p('אחד'), p('ביניים'), p('שניים'))
for (const t of ['אחד', 'שניים']) {
  caret(t)
  C.applyFormat({ levels: MULTILEVEL[3].levels })
}
C.runCommand('list_continue')
await open('list_levels')
await click([...dlg().querySelectorAll('.ll-levels button')][0])
type('אחרי המספר', ')')
await ok()
o.levelsContinue = labels()
set(p('בלי רשימה'))
await w(50)
o.outside = [
  (C.runCommand('list_value'), await w(400), !!dlg()),
  [...document.querySelectorAll('.toast')].at(-1)?.firstChild.textContent
]

// ---- לחיצה ימנית ----
abc()
C.runCommand('list_num')
caret('אחד')
await w(50)
const rightClick = async sel => {
  const e = app.view.dom.querySelector(sel),
    r = e.getBoundingClientRect()
  e.dispatchEvent(
    new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.right - 8, clientY: r.top + 6 })
  )
  await w(60)
  const row = [...document.querySelectorAll('.menu .mi')].find(m => m.textContent.trim().startsWith('רשימה'))
  row?.click()
  await w(60)
  const items = [...document.querySelectorAll('.msub .mi')]
  return { items: items.map(m => m.dataset.cmd), run: id => items.find(m => m.dataset.cmd === id).click() }
}
const second = await rightClick('li:nth-child(2) p')
second.run('list_from_one')
await w(60)
o.context = [second.items, labels()]
abc()
C.runCommand('list_bullet')
await w(50)
o.contextBullets = (await rightClick('li p')).items
key('Escape')
key('Escape')
set(p('בלי רשימה'))
await w(50)
o.contextNone = (await rightClick('p')).items
key('Escape')

// ---- המראה: המקום של התווית, של השורה הראשונה ושל השנייה (בנקודות, מהצד הימני של הטור) ----
const ol = (attrs, ...items) =>
  S.nodes.ordered_list.create(
    { id: newId(), ...attrs },
    items.map(c => S.nodes.list_item.create(null, c))
  )
const one = (spec, order = 1) => ol({ levels: cleanLevels([spec]), order }, [p('א' + text)])
const legal = cleanLevels(MULTILEVEL[0].levels)
const samples = () => [
  ol({ kind: 'decimal' }, [p('א' + text)]),
  ol({ kind: 'heb', order: 123 }, [p('א' + text)]),
  ol({ levels: legal }, [p('א' + text), ol({}, [p('א' + text), ol({}, [p('א' + text)])])]),
  one({ fmt: 'hebrew1', text: '%1.', ind: { start: 1200, hang: 900 } }, 123),
  one({ fmt: 'hebrew1', text: 'סעיף %1', suff: 'space', ind: { start: 400, hang: 400 } }),
  one({ fmt: 'lowerRoman', text: '%1.', jc: 'end', ind: { start: 1000, hang: 300 } }, 3),
  one({ fmt: 'bullet', text: '➢', color: '#aa0000', size: 16 })
]
const range = document.createRange()
const pt = x => Math.round((x * 72) / 96)
function lines(e) {
  // המקום שבו מתחילה כל שורה: הקצה הימני של האות הראשונה שלה
  const out = []
  const walk = document.createTreeWalker(e, NodeFilter.SHOW_TEXT)
  while (walk.nextNode()) {
    const n = walk.currentNode
    if (n.parentElement.closest('.pw-w')) continue
    for (let i = 0; i < n.length; i++) {
      range.setStart(n, i)
      range.setEnd(n, i + 1)
      const r = range.getClientRects()[0]
      if (r?.width && (!out.length || r.top > out.at(-1).top + 6)) out.push(r)
    }
  }
  return out.map(r => r.right)
}
const looks = (root, zoom = 1) =>
  [...root.querySelectorAll('li')].map(li => {
    let top = li
    while (top.parentElement.closest('.lst')) top = top.parentElement.closest('.lst')
    const edge = top.getBoundingClientRect().right,
      css = getComputedStyle(li, '::before'),
      q = li.querySelector('p')
    return [
      li.dataset.label || 'המשך',
      ...lines(q)
        .slice(0, 2)
        .map(x => pt((edge - x) / zoom)),
      css.color === 'rgb(170, 0, 0)' ? 'אדום' : '',
      css.transform === 'none' ? '' : 'הפוך'
    ]
      .join(' ')
      .trim()
  })
set(...samples())
await w(900)
o.editor = looks(app.view.dom)
const host = document.createElement('div'),
  out = document.createElement('div')
host.style.cssText = 'position:absolute;left:-30000px;top:0'
out.style.cssText = 'position:absolute;left:0;top:0;z-index:9999'
document.body.append(host, out)
for (const name of ['lines', 'book', 'classic']) {
  const meta = JSON.parse(JSON.stringify(app.meta))
  if (name === 'classic') meta.layout.body.engine = 'classic'
  app.prefs.layoutEngine = name === 'lines' ? 'lines' : 'book'
  out.replaceChildren()
  const r = await layoutDocument(app.view.state.doc, meta, host, out, {})
  r.pages.forEach((_, i) => r.draw?.(i))
  await w(50)
  // פסקה בתוך רשימה פנימית מצוירת במנוע השורות עם עותק של הפריטים שמעליה, בלי התווית שלהם
  const got = looks(out).filter(x => !x.startsWith('המשך'))
  o[name] = [r.engine || name, JSON.stringify(got) === JSON.stringify(o.editor) ? 'כמו בעורך' : got]
}
app.prefs.layoutEngine = 'lines'
out.remove()
host.remove()

// פריט ארוך שנחתך בין עמודים: התווית מופיעה פעם אחת בגיליונות ההדפסה
const long = text.repeat(60)
set(
  ...Array.from({ length: 3 }, (_, i) => p('פתיחה ' + i + text.repeat(3))),
  ol({ kind: 'decimal-parens' }, [p('ארוך' + long)], [p('אחריו')])
)
const pw = services.pageWrite
for (let i = 0, same = 0, was = ''; i < 100 && same < 6; i++) {
  await w(100)
  const now = pw.pages.length + '/' + pw.lastMs
  same = now === was ? same + 1 : 0
  was = now
}
const PS = await import('ky/src/ui/pages/printsheet.js')
const sheets = document.createElement('div')
sheets.style.cssText = 'position:absolute;left:0;top:0;z-index:9999'
document.body.append(sheets)
PS.buildSheets(
  PS.sheetContext(pw),
  pw.pages.map((_, i) => i),
  sheets
)
await w(50)
o.sheets = [...sheets.children].map(sheet =>
  [...sheet.querySelectorAll('li')].map(
    li => getComputedStyle(li, '::before').content + ' ' + li.textContent.trim().slice(0, 6)
  )
)
sheets.remove()
return o
