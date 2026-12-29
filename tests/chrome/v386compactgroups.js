const { app } = await import('ky/src/ctx.js')
const { groupPicker } = await import('ky/src/ui/shell/ribbon/compact.js')
const previous = { ...app.prefs }
Object.assign(app.prefs, {
  familiarUi: true,
  officeRibbon: true,
  uxNavigation: true,
  visualPlaces: true,
  ribbonArrangement: 'previous'
})
const render = (tab, ids, memory = new Map(), preferred) => {
  const host = document.createElement('div')
  for (const id of ids) {
    const group = document.createElement('div')
    group.dataset.g = id
    group._group = { name: id }
    host.append(group)
  }
  groupPicker(host, tab, preferred, memory)
  return host
}
const buttons = host => [...host.querySelectorAll('[data-pick]')].map(b => b.dataset.pick)
const current = host => host.querySelector('[data-g]:not(.ribbon-narrow-off)').dataset.g
const select = (host, id) => host.querySelector('[data-pick="' + id + '"]').click()
const ids = ['h_clip', 'h_font', 'h_para', 'h_style', 'h_edit', 'h_torah']
const memory = new Map()
let home = render('home', ids, memory)
const out = {}
out.home = buttons(home).join() === ids.join() && !home.querySelector('select') && current(home) === 'h_font'
select(home, 'h_clip')
out.clip = current(home) === 'h_clip' && memory.get('home') === 'h_clip'
home = render('home', ids, memory)
out.restore =
  current(home) === 'h_clip' && home.querySelector('[data-pick=h_clip]').getAttribute('aria-pressed') === 'true'
select(home, 'h_edit')
out.edit = current(home) === 'h_edit'
const custom = render('home', ['h_style', 'my_group', 'h_clip'], memory)
out.custom = buttons(custom).join() === 'h_style,h_clip' && custom.querySelector('select').options.length === 2
const picker = custom.querySelector('select')
picker.value = 'my_group'
picker.dispatchEvent(new Event('change'))
out.customPick = current(custom) === 'my_group'
for (const [tab, known, more] of [
  ['insert', ['i_pages', 'i_obj', 'i_refs'], 'i_struct'],
  ['page', ['l_orientation', 'l_sections', 'l_spacing'], 'l_header'],
  ['notes', ['n_add', 'n_nav', 'n_cfg'], 'n_desk']
]) {
  const group = render(tab, [...known, more])
  select(group, known[2])
  out[tab] =
    buttons(group).join() === known.join() &&
    current(group) === known[2] &&
    group.querySelector('select').options[1].value === more
}
app.prefs.officeRibbon = false
const old = render('home', ids)
out.legacy = !buttons(old).length && old.querySelector('select').options.length === ids.length
Object.assign(app.prefs, previous)
return out
