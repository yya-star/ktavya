// תוספים: התקנה, לשונית בחלונית הצד, השער (הרשאות), עריכה כצעד ביטול אחד, אירועים, הסרה
const { app } = await import('ky/src/ctx.js')
const { example } = await import('ky/src/doc/examples.js')
const { makeTab, addTab } = await import('ky/src/io/fileops.js')
const store = await import('ky/src/plugins/store.js')
const { readManifest } = await import('ky/src/plugins/manifest.js')
const wait = ms => new Promise(r => setTimeout(r, ms))
const until = async (f, ms = 4000) => {
  for (let t = 0; t < ms; t += 50) {
    const v = f()
    if (v) return v
    await wait(50)
  }
  return null
}
const ex = example('writing')
addTab(makeTab(ex.doc, ex.meta))
await wait(800)
const o = {}
const err = m => {
  try {
    readManifest(m)
    return null
  } catch (e) {
    return e.message
  }
}
const base = { id: 'p1', name: 'בדיקה', version: '1', api: 2 }
o.manifest = {
  ok: err(base),
  badId: !!err({ ...base, id: 'P 1' }),
  newerApi: err({ ...base, api: 9 }),
  unknownPerm: err({ ...base, permissions: ['read', 'teleport'] })
}
const page = () => `<!doctype html><body><script src="main.js"></script></body>`
const pkg = (id, permissions, js) => ({
  manifest: readManifest({ id, name: 'תוסף ' + id, version: '1', api: 2, permissions, pane: { title: id } }),
  files: { 'plugin.json': '{}', 'index.html': page(), 'main.js': js }
})
const report = `const done = (k, v) => ktavya.settings.set(k, v);`
store.installPlugin(
  pkg(
    'writer',
    ['read', 'edit'],
    `${report}
(async () => {
  const sys = await ktavya.doc.systems()
  await ktavya.edit.insertText('«מתוסף»')
  const ctx = await ktavya.doc.context(20)
  await ktavya.edit.insertNote(sys[0].id, 'ביאור מתוסף')
  ktavya.on('selection', s => done('sel', s.text))
  done('ready', { sys: sys.length, before: ctx.before.slice(-7) })
})().catch(e => done('ready', 'ERR ' + e.message))`
  ),
  ['read', 'edit']
)
store.installPlugin(
  pkg(
    'reader',
    ['read'],
    `${report}
ktavya.edit.insertText('x').then(() => done('r', 'allowed'), e => done('r', e.message))`
  ),
  ['read']
)
const { ls } = await import('ky/src/io/disk.js')
const got = id => JSON.parse(ls.getItem('ky-plugin-settings-' + id) || '{}')
// התוסף עולה כשפותחים את הלשונית שלו
const v = app.view
v.dispatch(v.state.tr.setSelection(app.view.state.selection.constructor.atStart(v.state.doc)))
const sizeBefore = v.state.doc.content.size
// בלשונית של חלונית הצד הימנית (ההגדרה "חלונית התוסף"; ברירת המחדל – בצד שמאל, למטה)
app.prefs.pluginLeft = false
app.ui.applyLayout()
app.ui.sidePane('plugin:writer')
o.tab = !!(await until(() => document.querySelector('.ol-tab.active[title="תוסף: writer"]')))
o.frame = !!(await until(() => document.querySelector('.ol-plugin iframe.plugin-frame:not([hidden])')))
o.sandbox = document.querySelector('.plugin-frame')?.getAttribute('sandbox')
o.ready = (await until(() => got('writer').ready)) || null
o.inserted = app.view.state.doc.textContent.includes('«מתוסף»')
o.note = 0
app.view.state.doc.descendants(x => {
  if (x.type.name === 'note' && x.textContent === 'ביאור מתוסף') o.note++
})
// אירוע בחירה
const { TextSelection } = await import('prosemirror-state')
let from = 0
app.view.state.doc.descendants((x, pos) => {
  if (!from && x.isText && x.text.includes('«מתוסף»')) from = pos + x.text.indexOf('«מתוסף»')
})
app.view.dispatch(app.view.state.tr.setSelection(TextSelection.create(app.view.state.doc, from, from + 7)))
o.selEvent = await until(() => got('writer').sel)
// תוסף בלי הרשאת עריכה – נדחה בשער
app.ui.sidePane('plugin:reader')
o.denied = await until(() => got('reader').r)
// בצד שמאל, במקום העימוד: אותו דף של התוסף עובר לחלונית השמאלית
app.prefs.pluginLeft = true
app.ui.applyLayout()
app.ui.openLeft('plugin:writer')
o.left = !!(await until(() =>
  document.querySelector('.plugin-dock:not(.hidden) .dock-body iframe.plugin-frame:not([hidden])')
))
app.ui.openLeft('pages')
// הסרה – הלשונית נעלמת
store.removePlugin('writer')
store.removePlugin('reader')
await wait(300)
o.afterRemove = {
  tabs: document.querySelectorAll('.ol-tab[title^="תוסף:"]').length,
  frames: document.querySelectorAll('.plugin-frame').length
}
// הפקודה לחלון הניהול
o.command = (await import('ky/src/commands.js')).commands.get('plugins')?.name || null
const { runCommand } = await import('ky/src/commands.js')
runCommand('plugins')
await wait(300)
const dlg = document.querySelector('.dlg[aria-label="תוספים"]')
o.dialog = dlg ? [...dlg.querySelectorAll('.plg-actions button')].map(b => b.textContent) : null
dlg?.querySelector('.dlg-x')?.click()
return o
