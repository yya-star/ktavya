// גלריית המפרידים: קבוצות, תצוגה מקדימה, בחירה במקלדת, הוספה ועריכה בצעד ביטול אחד, והפקדים שלא שייכים לצורה כבויים
const { docState } = await import('ky/src/ctx/doc.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { dividerDialog } = await import('ky/src/ui/dividerdlg.js')
const { newId } = await import('ky/src/util.js')
const { TextSelection } = await import('prosemirror-state')
const { undo } = await import('prosemirror-history')
const w = ms => new Promise(r => setTimeout(r, ms))
const o = {}
const v = docState.view
const P = t => S.nodes.paragraph.create({ id: newId() }, S.text(t))
v.dispatch(v.state.tr.replaceWith(0, v.state.doc.content.size, [P('ראשון'), P('שני')]))
v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, 3)))
const dlg = () => document.querySelector('.dv-dlg')
const $ = q => dlg()?.querySelector(q)
const $$ = q => [...(dlg()?.querySelectorAll(q) || [])]
const shown = () => $$('.gal-card').filter(b => b.offsetParent)
const press = key =>
  document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
const chosen = () => $$('.gal-card[aria-checked="true"]').map(b => b.dataset.id)
const button = text => $$('button').find(b => b.textContent.trim() === text)
const nodes = () => {
  const out = []
  v.state.doc.descendants(n => {
    if (n.type.name === 'divider') out.push({ ...n.attrs, id: 0 })
  })
  return out
}
const before = JSON.stringify(v.state.doc)
await w(700) // שההוספה לא תצטרף להיסטוריה של הכנת המסמך

// ---------- מה יש בחלון ----------
dividerDialog(null)
await w(300)
o.groups = $$('.gal-group').map(g => [g.getAttribute('aria-label'), g.querySelectorAll('.gal-card').length > 0].join())
o.drawn = $$('.gal-card').every(
  b => b.querySelector('.gal-art').firstElementChild && b.querySelector('.gal-name').textContent
)
o.stops = $$('.gal-card[tabindex="0"]').length
o.start = [chosen(), document.activeElement === $('input[type=text]')]

// ---------- כיתוב, סינון ומקלדת ----------
const input = $('input[type=text]')
input.value = 'סימן א'
input.dispatchEvent(new Event('input', { bubbles: true }))
$('.gal-filter[data-group=rich]').click()
o.filtered = [new Set(shown().map(b => b.closest('section').dataset.group)).size, $$('.gal-card[tabindex="0"]').length]
const list = shown().map(b => b.dataset.id)
$('.gal-card[tabindex="0"]').focus()
press('ArrowLeft')
o.left = chosen()[0] === list[1] && document.activeElement.dataset.id === list[1]
press('ArrowDown')
o.down = list.indexOf(chosen()[0]) > 1
press('ArrowUp')
o.up = chosen()[0] === list[1]
press('End')
o.end = chosen()[0] === list.at(-1)
press('Home')
o.home = chosen()[0] === list[0]
o.preview = [$('.dv-prev .dvo')?.dataset.kind === list[0], $('.dv-prev').textContent]

// ---------- הפקדים לפי הצורה ----------
const controls = kind => {
  $('.gal-filter[data-group=""]').click()
  $(`[data-id="${kind}"]`).click()
  const [width, size] = $$('.dv-top select')
  return [kind, !width.disabled, !size.disabled, !!$$('.dv-top input[type=checkbox]')[0]?.offsetParent].join()
}
o.controls = ['line', 'stars', 'divider-leaf', 'tail-spray', 'medallion-pearls'].map(controls)

// ---------- הוספה ----------
controls('divider-leaf')
const [width] = $$('.dv-top select')
width.value = '90'
width.dispatchEvent(new Event('change', { bubbles: true }))
$('.gal-card[aria-checked="true"]').focus()
press('Enter')
await w(200)
o.closed = !dlg()
o.inserted = nodes()
undo(v.state, v.dispatch)
o.undone = JSON.stringify(v.state.doc) === before

// ---------- עריכה ----------
v.dispatch(v.state.tr.insert(v.state.doc.firstChild.nodeSize, S.nodes.divider.create({ id: newId(), kind: 'line' })))
await w(700)
const pos = v.state.doc.firstChild.nodeSize,
  was = JSON.stringify(v.state.doc)
dividerDialog(pos)
await w(200)
o.editing = chosen()
button('עדכון').click()
await w(150)
o.untouched = JSON.stringify(v.state.doc) === was
dividerDialog(pos)
await w(200)
controls('medallion-wreath')
button('עדכון').click()
await w(150)
o.edited = nodes()
undo(v.state, v.dispatch)
o.undoEdit = JSON.stringify(v.state.doc) === was
return o
