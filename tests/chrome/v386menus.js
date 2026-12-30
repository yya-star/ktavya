const { app } = await import('ky/src/ctx.js')
const { TextSelection } = await import('prosemirror-state')
const { closeMenu, menu } = await import('ky/src/ui/dom.js')
const { qaList } = await import('ky/src/ui/shell/quick-access.js')
const q = s => document.querySelector(s)
const wait = (ms = 100) => new Promise(r => setTimeout(r, ms))
const key = (target, k) =>
  target.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }))
const ctx = target => target.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))
const root = () => q('.menu:not(.msub)')
const row = id => root().querySelector('[data-cmd="' + id + '"]')
const old = { ...app.prefs, qa: [...qaList()] }
Object.assign(app.prefs, {
  familiarUi: true,
  officeRibbon: true,
  uxNavigation: true,
  visualPlaces: true,
  ribbonArrangement: 'previous',
  ribbonTab: 'home',
  ribbonCollapsed: false,
  qa: ['save', 'undo', 'redo']
})
await app.file.newDoc('mb')
const v = app.view
v.dispatch(v.state.tr.insertText('טקסט לדוגמה', 1))
app.applyTheme()
app.emit('ribbon')
await wait(300)
const o = {}
const clip = q('[data-g=h_clip]')
o.clip = ['cut', 'copy', 'format_painter'].every(id =>
  clip.querySelector('[data-cmd="' + id + '"]')?.classList.contains('lblb')
)
const more = clip.querySelector('.rb-split:has([data-cmd=format_painter]) .split-more')
more.click()
o.painter = !!row('format_copy') && !!row('format_paste')
o.expand = more.getAttribute('aria-expanded') === 'true'
more.click()
o.toggle = !root() && more.getAttribute('aria-expanded') === 'false'
const cmd = q('.ribbon [data-cmd=mark_bold]')
ctx(cmd)
const findQA = text => [...root().querySelectorAll('.mi')].find(r => r.textContent === text)
findQA('הוספה לסרגל הגישה המהירה').click()
o.qaAdd = qaList().includes('mark_bold') && !!q('.qa-cmd[data-cmd=mark_bold]')
ctx(q('.ribbon [data-cmd=mark_bold]'))
findQA('הסרה מסרגל הגישה המהירה').click()
o.qaRemove = !qaList().includes('mark_bold') && !q('.qa-cmd[data-cmd=mark_bold]')
const select = (a, b = a) => {
  v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, a, b)))
  v.focus()
}
select(2)
ctx(v.dom)
o.caret =
  row('copy').getAttribute('aria-disabled') === 'true' &&
  row('cut').getAttribute('aria-disabled') === 'true' &&
  document.activeElement === row('paste')
row('copy').click()
o.disabledClick = !!root()
closeMenu()
select(1, 5)
ctx(v.dom)
const children = [...root().querySelectorAll('.mi')]
const heading = children.find(r => r.textContent.trim() === 'הוספת ביאור ◂')
o.order =
  children.indexOf(row('font_dialog')) < children.indexOf(heading) &&
  children.indexOf(row('para_dialog')) < children.indexOf(heading)
o.copy = !row('copy').hasAttribute('aria-disabled') && row('copy').querySelector('.k').textContent === 'Ctrl+C'
const text = children.find(r => r.textContent.trim() === 'עיצוב טקסט ◂')
text.focus()
key(text, 'ArrowLeft')
o.submenu = text.getAttribute('aria-expanded') === 'true' && !!q('.msub [data-cmd=mark_bold]')
key(document.activeElement, 'Escape')
o.back = text.getAttribute('aria-expanded') === 'false' && document.activeElement === text
key(text, 'Enter')
q('.msub [data-cmd=mark_bold]').click()
o.format =
  v.state.doc.rangeHasMark(1, 5, v.state.schema.marks.bold) &&
  v.state.selection.from === 1 &&
  v.state.selection.to === 5
ctx(v.dom)
const again = [...root().querySelectorAll('.mi')].find(r => r.textContent.trim() === 'עיצוב טקסט ◂')
again.click()
o.checked = q('.msub [data-cmd=mark_bold]').getAttribute('aria-checked') === 'true'
v.dispatch(v.state.tr.insertText('ש', 1))
const changed = v.state.doc
q('.msub [data-cmd=mark_bold]').click()
o.stale = v.state.doc.eq(changed)
const border = q('.ribbon [data-menu-items~=para_border_box]')
border.click()
o.border = row('para_border_box')?.hasAttribute('aria-checked') && !!row('para_border_box')?.querySelector('.mi-icon')
closeMenu()
const N = v.state.schema.nodes
const cell = () => N.table_cell.create(null, [N.paragraph.create(null, v.state.schema.text('תא'))])
const table = N.table.create({ id: 'menu-table' }, [N.table_row.create(null, [cell(), cell()])])
const canvas = document.createElement('canvas')
canvas.width = canvas.height = 2
canvas.getContext('2d').fillRect(0, 0, 2, 2)
const pic = N.image.create({ id: 'menu-image', src: canvas.toDataURL(), width: 20 })
v.dispatch(v.state.tr.insert(v.state.doc.content.size, [table, pic]))
await wait()
ctx(v.dom.querySelector('td'))
// הוספת שורה ועמודה בתת־תפריט "הוספה", כמו ב־Word
;[...root().querySelectorAll('.mi')].find(r => r.textContent.trim() === 'הוספה ◂')?.click()
o.table =
  !!q('.msub [data-cmd=table_row]') &&
  !!q('.msub [data-cmd=table_col]') &&
  ![...root().querySelectorAll('.mi')].some(r => r.textContent.trim() === 'הוספת ביאור ◂')
closeMenu()
ctx(v.dom.querySelector('figure.img-ed'))
o.image = !!row('image_props') && !!row('copy') && !row('copy').hasAttribute('aria-disabled') && !row('font_dialog')
closeMenu()
const host = document.createElement('button')
document.body.append(host)
let ran = 0
menu(
  host,
  [
    '-',
    { label: 'כותרת', cls: 'mhead' },
    '-',
    '-',
    { label: 'כבוי', disabled: true, run: () => ran++ },
    { label: 'פעולה', run: () => ran++ },
    { label: 'בחירה', run: () => ran++ },
    '-'
  ],
  { commandRows: true }
)
o.clean = root().querySelectorAll('.msep').length === 1
root().querySelector('.mhead').click()
root().querySelector('[aria-disabled=true]').click()
o.inert = ran === 0 && !!root() && document.activeElement.textContent === 'פעולה'
key(document.activeElement, 'ב')
o.typeahead = document.activeElement.textContent === 'בחירה'
key(document.activeElement, 'Enter')
o.action = ran === 1 && !root()
host.remove()
// כאשר אין מקום מלא משני צדי התפריט, תפריט המשנה חייב עדיין להיות בתוך החלון.
menu({ x: innerWidth - 8, y: innerHeight - 8 }, [{ label: 'תפריט משנה', sub: [{ label: 'פעולה', run: () => {} }] }])
await wait()
Object.assign(root().style, { width: innerWidth - 20 + 'px', maxWidth: 'none', left: '8px', right: 'auto' })
root().querySelector('.has-sub').click()
await wait()
const bounds = q('.msub').getBoundingClientRect()
o.fits = bounds.left >= 0 && bounds.right <= innerWidth && bounds.top >= 0 && bounds.bottom <= innerHeight
closeMenu()
Object.assign(app.prefs, old)
app.applyTheme()
app.emit('ribbon')
return o
