// תוספים, שלב 2: פקודות (F2, קיצור, לשונית "תוספים"), פסקאות ומיקומים, סימונים ולחיצה עליהם, הגדרות עימוד
const { app } = await import('ky/src/ctx.js')
const { example } = await import('ky/src/doc/examples.js')
const { makeTab, addTab } = await import('ky/src/io/fileops.js')
const store = await import('ky/src/plugins/store.js')
const { readManifest } = await import('ky/src/plugins/manifest.js')
const { commands, runCommand, shortcutMap } = await import('ky/src/commands.js')
const { ls } = await import('ky/src/io/disk.js')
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
const got = id => JSON.parse(ls.getItem('ky-plugin-settings-' + id) || '{}')
const o = {}
const install = (id, permissions, manifest, js) =>
  store.installPlugin(
    {
      manifest: readManifest({ id, name: 'תוסף ' + id, version: '1', api: 2, permissions, ...manifest }),
      files: {
        'plugin.json': '{}',
        'index.html': '<!doctype html><body><script src="main.js"></script></body>',
        'main.js': 'const done = (k, v) => ktavya.settings.set(k, v);\n' + js
      }
    },
    permissions
  )
o.badCommand = (() => {
  try {
    readManifest({ id: 'x1', name: 'x', version: '1', api: 2, commands: [{ id: 'a', name: 'a', key: 'Ctrl+S' }] })
  } catch (e) {
    return e.message
  }
})()
// פקודה מפעילה תוסף שהחלונית שלו סגורה; הסימון והלחיצה עליו
install(
  'refs',
  ['read', 'edit', 'mark'],
  {
    pane: { title: 'מקורות' },
    commands: [
      { id: 'scan', name: 'סימון מקורות', icon: 'מ', key: 'Mod-Alt-F9' },
      { id: 'quiet', name: 'בלי רצועה', ribbon: false }
    ]
  },
  `ktavya.on('command', async c => {
  const paras = await ktavya.doc.paragraphs()
  const marks = []
  for (const p of paras) {
    const i = p.text.indexOf('ה')
    if (i >= 0) marks.push({ para: p.key, start: i, end: i + 1, id: p.key, style: 'dotted', title: 'מקור' })
  }
  const n = await ktavya.marks.set(marks)
  const first = paras.find(p => p.text.length > 3)
  await ktavya.doc.goto(first.key, 2)
  const cur = await ktavya.doc.cursor()
  await ktavya.edit.replaceRange(first.key, 0, 1, '§')
  done('cmd', { c: c.id, paras: paras.length, n, cur, key: first.key, after: (await ktavya.doc.paragraph(first.key)).slice(0, 1) })
})
ktavya.on('mark', m => done('mark', m.id))
ktavya.on('change', ch => done('change', ch))`
)
install(
  'pages',
  ['read', 'layout'],
  {},
  `(async () => {
  const L = await ktavya.layout.get()
  await ktavya.layout.set('page', 'top', L.page.top + 1)
  let wrong = null
  try { await ktavya.layout.set('page', 'top', 'abc') } catch (e) { wrong = e.message }
  const id = await ktavya.layout.addSystem('הגהות', '#336699')
  await ktavya.layout.setSystem(id, 'name', 'הגהות המחבר')
  done('layout', { template: L.template, presets: L.presets.length, wrong, id })
})().catch(e => done('layout', 'ERR ' + e.message))`
)
install(
  'nolayout',
  ['read'],
  {},
  `ktavya.layout.set('page', 'top', 5).then(() => done('r', 'allowed'), e => done('r', e.message))`
)
await wait(200)
const cmd = commands.get('plg.refs.scan')
o.command = cmd ? { name: cmd.name, group: cmd.group, key: cmd.key, mapped: shortcutMap()['Mod-Alt-F9'] } : null
o.quiet = !!commands.get('plg.refs.quiet')
// הלשונית "תוספים" ברצועה, עם הפקודה שמיועדת לרצועה בלבד
const tab = await until(() => [...document.querySelectorAll('.rtab')].find(b => b.textContent.trim() === 'תוספים'))
o.ribbonTab = !!tab
tab?.click()
await wait(300)
o.ribbonButtons = [...document.querySelectorAll('[data-g="plg_refs"] [data-cmd]')].map(b => b.dataset.cmd)
const marginBefore = app.meta.layout.page.top
const sysBefore = app.meta.systems.length
// התוספים בלי חלונית רצים מוסתרים; refs מופעל מהפקודה
const { ensureFrame } = await import('ky/src/plugins/host.js')
ensureFrame('pages')
ensureFrame('nolayout')
runCommand('plg.refs.scan')
o.cmd = await until(() => got('refs').cmd)
o.marks = document.querySelectorAll('.plg-mark.plg-dotted[data-plugin="refs"]').length
const { marksKey } = await import('ky/src/plugins/marks.js')
o.markState = marksKey.getState(app.view.state)?.get('refs')?.find().length ?? null
o.inDoc = app.view.state.doc.textContent.includes('§')
const mark = document.querySelector('.plg-mark[data-plugin="refs"]')
if (mark) {
  const r = mark.getBoundingClientRect()
  const pos = app.view.posAtCoords({ left: r.left + r.width / 2, top: r.top + r.height / 2 })
  app.view.someProp('handleClick', f => f(app.view, pos.pos, new MouseEvent('click')))
}
o.markClick = await until(() => got('refs').mark)
o.change = await until(() => got('refs').change)
o.layout = await until(() => got('pages').layout)
// המזהים של הפסקאות אקראיים: כל אחד נבדק מול הפסקאות שבמסמך, ובתוצאה נכתב ID
const paraIds = new Set()
app.view.state.doc.descendants(n => {
  if (n.isTextblock) paraIds.add(n.attrs.id)
})
const known = id => (paraIds.has(id) ? 'ID' : 'wrong paragraph')
if (o.cmd) {
  o.cmd.key = known(o.cmd.key)
  if (o.cmd.cur) o.cmd.cur.para = known(o.cmd.cur.para)
}
if (o.markClick) o.markClick = known(o.markClick)
if (o.change?.paragraphs) o.change.paragraphs = o.change.paragraphs.map(known)
// Verify the returned ID against the new system even when its random suffix has no digits.
if (o.layout && typeof o.layout === 'object') {
  o.layout.id = o.layout.id && o.layout.id === app.meta.systems.at(-1)?.id ? 'ID' : 'wrong system'
}
o.marginStep = app.meta.layout.page.top - marginBefore
o.system = app.meta.systems.length - sysBefore
o.systemName = app.meta.systems.at(-1)?.name
o.denied = await until(() => got('nolayout').r)
// כיבוי – הפקודות, הלשונית והסימונים יורדים
store.setPluginEnabled('refs', false)
await wait(300)
o.off = {
  command: commands.has('plg.refs.scan'),
  tab: [...document.querySelectorAll('.rtab')].some(b => b.textContent.trim() === 'תוספים'),
  marks: document.querySelectorAll('.plg-mark').length
}
for (const id of ['refs', 'pages', 'nolayout']) store.removePlugin(id)
app.meta.layout.page.top = marginBefore
return o
