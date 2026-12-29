const { app } = await import('ky/src/ctx.js')
const { readManifest } = await import('ky/src/plugins/manifest.js')
const store = await import('ky/src/plugins/store.js')
const host = await import('ky/src/plugins/host.js')
const id = 'same-length'
const add = value =>
  store.installPlugin(
    {
      manifest: readManifest({ id, name: 'test', version: '1.0.0', api: 2, permissions: [], pane: { title: 'test' } }),
      files: { 'index.html': '<p>' + value + '</p>' }
    },
    []
  )
try {
  add('Alpha')
  app.ui.sidePane('plugin:' + id)
  const old = host.ensureFrame(id)
  old.subs.add('change')
  old.queue.push({ event: 'command' })
  add('Bravo')
  const current = host.ensureFrame(id)
  return {
    replaced: old !== current && !old.iframe.isConnected && current.iframe.srcdoc.includes('Bravo'),
    visible: !current.iframe.hidden,
    clean: !current.subs.size && !current.queue.length && !old.queue.length
  }
} finally {
  store.removePlugin(id)
}
