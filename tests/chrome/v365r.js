// תוספים, שלב 3: תוספים מתיקיית התוספים (מתקין משלהם), אישור ודחייה, וחלק מקומי (helper) דרך המפעיל.
// המפעיל מדומה כאן (fetch); הצד של Go נבדק ב־go test (TestPluginFolderAndHelper)
const { example } = await import('ky/src/doc/examples.js')
const { makeTab, addTab } = await import('ky/src/io/fileops.js')
const store = await import('ky/src/plugins/store.js')
const { syncFolderPlugins } = await import('ky/src/plugins/folder.js')
const { ensureFrame } = await import('ky/src/plugins/host.js')
const { disk, ls } = await import('ky/src/io/disk.js')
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
await wait(600)
const o = {}
const plugin = (id, js, extra = {}) => ({
  id,
  helper: true,
  files: {
    'plugin.json': JSON.stringify({
      id,
      name: 'תוסף ' + id,
      version: '1',
      api: 2,
      permissions: ['read', 'helper'],
      helper: 'bin/h.exe',
      ...extra
    }),
    'index.html': '<!doctype html><body><script src="main.js"></script></body>',
    'main.js': 'const done = (k, v) => ktavya.settings.set(k, v);\n' + js
  }
})
let folder = [
  plugin(
    'otz',
    `ktavya.helper.call('lookup', { ref: 'שו״ע או״ח א' }).then(r => done('r', r), e => done('r', 'ERR ' + e.message))`
  ),
  plugin('nope', '')
]
const calls = []
const realFetch = window.fetch
window.fetch = async (url, init) => {
  if (url === '/api/plugins/list') return new Response(JSON.stringify({ plugins: folder }))
  if (url === '/api/plugins/call') {
    const q = JSON.parse(init.body)
    calls.push(q.plugin + ':' + q.method)
    return new Response(JSON.stringify({ result: { got: q.params, by: q.plugin } }))
  }
  return realFetch(url, init)
}
const wasOn = disk.on
disk.on = true
try {
  const asked = []
  const confirm = async (m, update) => (asked.push(m.id + (update ? ':update' : '')), m.id !== 'nope')
  await syncFolderPlugins(confirm)
  const otz = store.installedPlugins().find(p => p.manifest.id === 'otz')
  o.first = {
    asked: [...asked],
    installed: !!otz,
    folder: otz?.folder,
    granted: otz?.granted,
    nope: !!store.pluginById('nope')
  }
  ensureFrame('otz')
  o.helper = await until(() => JSON.parse(ls.getItem('ky-plugin-settings-otz') || '{}').r)
  o.calls = calls
  // שוב, בלי שינוי – לא שואלים; nope נדחה – לא שואלים עליו שוב
  asked.length = 0
  await syncFolderPlugins(confirm)
  o.again = [...asked]
  // גרסה חדשה עם הרשאה נוספת – שואלים כעדכון, וההרשאה נוספת
  folder[0] = plugin('otz', '', { version: '2', permissions: ['read', 'helper', 'edit'] })
  await syncFolderPlugins(confirm)
  o.update = {
    asked: [...asked],
    granted: store.pluginById('otz')?.granted,
    version: store.pluginById('otz')?.manifest.version
  }
  // הוסר מהתיקייה (הסרת ההתקנה) – יורד מהרשימה
  folder = []
  await syncFolderPlugins(confirm)
  o.removed = !store.installedPlugins().some(p => p.manifest.id === 'otz')
} finally {
  disk.on = wasOn
  window.fetch = realFetch
}
// תוסף עם חלק מקומי לא נכנס מתיקייה שנבחרה בחלון (רק דרך המתקין שלו)
o.picked = await store
  .readPluginFolder([
    new File(
      [JSON.stringify({ id: 'p2', name: 'x', version: '1', api: 2, permissions: ['helper'], helper: 'a.exe' })],
      'plugin.json'
    ),
    new File(['<p>'], 'index.html')
  ])
  .then(
    () => 'accepted',
    e => e.message
  )
// בלי המפעיל – הודעה ברורה
const off = plugin('off', `ktavya.helper.call('x').then(() => done('r', 'ok'), e => done('r', e.message))`)
store.installPlugin(store.packageOf(off.files), ['read', 'helper'], false, true)
ensureFrame('off')
o.noLauncher = await until(() => JSON.parse(ls.getItem('ky-plugin-settings-off') || '{}').r)
store.removePlugin('off')
return o
